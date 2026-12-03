import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { SettingsService } from "../../modules/settings/services/settings.service";
import { emailTemplate } from "./mail.template";
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transport?: Transporter;
  private sender = process.env.SMTP_USER || "";
  private from = process.env.MAIL_FROM || process.env.SMTP_USER || "";
  private recipient = process.env.ADMIN_NOTIFICATION_EMAIL || "";
  private origin = process.env.FRONTEND_URL || "";
  constructor(private readonly settings: SettingsService) {
    const pass = process.env.SMTP_APP_PASSWORD?.replace(/\s/g, "");
    if (this.sender && pass)
      this.transport = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: this.sender, pass },
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 8000,
      });
  }
  requireMail() {
    if (!this.transport)
      throw new ServiceUnavailableException("Email service is not configured");
  }
  frontendUrl(path: string) {
    let base: URL;
    try {
      base = new URL(this.origin);
    } catch {
      throw new ServiceUnavailableException("Frontend URL is not configured");
    }
    if (
      base.username ||
      base.password ||
      base.pathname !== "/" ||
      base.search ||
      base.hash ||
      (base.protocol !== "https:" &&
        !(
          base.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(base.hostname)
        ))
    )
      throw new ServiceUnavailableException("Invalid frontend URL");
    return new URL(path, base).toString();
  }
  private async send(
    to: string,
    subject: string,
    title: string,
    paragraphs: string[],
    action?: { label: string; url: string },
    from?: string,
  ) {
    this.requireMail();
    const cfg = await this.settings.effective();
    const brand = cfg.companyName || "Hantecctrade";
    const footer = [
      cfg.emailFooter,
      cfg.supportEmail && `Support: ${cfg.supportEmail}`,
      cfg.phoneNumber && `Phone: ${cfg.phoneNumber}`,
      cfg.whatsappNumber && `WhatsApp: ${cfg.whatsappNumber}`,
      cfg.address,
      cfg.websiteUrl,
    ].filter((line): line is string => Boolean(line));
    const result = await this.transport!.sendMail({
      from: {
        name: cfg.senderName || brand,
        address: from ?? (cfg.senderEmail || this.from),
      },
      ...(cfg.supportEmail ? { replyTo: cfg.supportEmail } : {}),
      to,
      subject,
      ...emailTemplate(title, paragraphs, action, { brand, footer }),
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    if (!result.accepted.length) throw new Error("SMTP rejected recipient");
  }
  async welcome(to: string) {
    try {
      await this.send(to, "Welcome to Hantecctrade", "Welcome to Hantecctrade", [
        "Thanks for creating a Hantecctrade account.",
        "To finish setting up your account, return to the app and complete the recovery-word confirmation.",
        "If you did not create this account, you can ignore this email.",
      ]);
    } catch {
      this.logger.warn("Welcome email delivery failed; registration remains valid.");
    }
  }
  /**
   * Returns the sender to use, or undefined to use the sender saved in the
   * admin settings. A requested address must be the settings sender, the
   * server default (MAIL_FROM / SMTP_USER) or listed in MAIL_FROM_ALLOWED.
   */
  async resolveFrom(requested?: string): Promise<string | undefined> {
    if (!requested?.trim()) return undefined;
    const cfg = await this.settings.effective();
    const allowed = [
      cfg.senderEmail,
      this.from,
      this.sender,
      ...(process.env.MAIL_FROM_ALLOWED || "").split(","),
    ]
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    if (!allowed.includes(requested.trim().toLowerCase()))
      throw new BadRequestException(
        "That sender address is not allowed. Set it as the sender email in Settings first.",
      );
    return requested.trim();
  }
  /** Sends one message to many recipients, one email each. Never throws. */
  async broadcast(
    recipients: string[],
    subject: string,
    message: string,
    from?: string,
  ) {
    const paragraphs = message.split(/\r?\n+/).filter(Boolean);
    let sent = 0;
    let failed = 0;
    for (const to of recipients) {
      try {
        await this.send(to, subject, subject, paragraphs, undefined, from);
        sent++;
      } catch {
        failed++;
      }
    }
    this.logger.log(`Message "${subject}": ${sent} sent, ${failed} failed`);
    return { sent, failed };
  }
  async reset(to: string, token: string) {
    const url = this.frontendUrl(
      "/reset-password#token=" + encodeURIComponent(token),
    );
    await this.send(
      to,
      "Reset your Hantecctrade password",
      "Reset your password",
      [
        "A password reset was requested for your Hantecctrade account. This link expires in 15 minutes and can only be used once.",
        "If you did not request this, you can ignore this email. Never share your reset link.",
      ],
      { label: "Reset password", url },
    );
  }
  async adminRequest(kind: "deposit", id: string) {
    // Do not send credentials, payment data or personal details to email.
    if (!this.recipient || !this.transport) {
      this.logger.warn(
        `Admin ${kind} email not configured; review in dashboard`,
      );
      return;
    }
    try {
      await this.send(
        this.recipient,
        `Hantecctrade: new test ${kind} request`,
        `New ${kind} request`,
        [
          `A ${kind} request is awaiting review.`,
          `Request ID: ${id}`,
          "Open the authenticated admin dashboard to review the request. This email is not evidence of any real payment.",
        ],
        { label: "Open Hantecctrade", url: this.frontendUrl("/") },
      );
    } catch {
      this.logger.warn(
        `Admin ${kind} email delivery failed; request remains in dashboard`,
      );
    }
  }
}
