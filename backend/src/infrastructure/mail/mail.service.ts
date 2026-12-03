import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { emailTemplate } from "./mail.template";
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transport?: Transporter;
  private sender = process.env.SMTP_USER || "";
  private recipient = process.env.ADMIN_NOTIFICATION_EMAIL || "";
  private origin = process.env.FRONTEND_URL || "";
  constructor() {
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
  ) {
    this.requireMail();
    const result = await this.transport!.sendMail({
      from: { name: "Hantecctrade", address: this.sender },
      to,
      subject,
      ...emailTemplate(title, paragraphs, action),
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
