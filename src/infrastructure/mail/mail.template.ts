const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      (
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }) as Record<string, string>
      )[c],
  );
export function emailTemplate(
  title: string,
  paragraphs: string[],
  action?: { label: string; url: string },
  extras: { brand?: string; footer?: string[] } = {},
) {
  const brand = extras.brand || "Hantecctrade";
  const footer = (extras.footer ?? []).filter(Boolean);
  const text = [
    title,
    ...paragraphs,
    ...(action ? [action.label + ": " + action.url] : []),
    ...(footer.length ? ["--", ...footer] : []),
  ].join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#edf1f5;font-family:Arial,sans-serif;color:#243247"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf1f5"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:white;border:1px solid #dbe2ea;border-radius:14px;overflow:hidden"><tr><td style="background:#111b2b;padding:24px 30px;color:#f5d78a;font-size:22px;font-weight:bold">◇ ${escapeHtml(brand)} <span style="font-size:12px;color:#e2e8f0"> </span></td></tr><tr><td style="padding:30px"><h1 style="font-size:25px;margin:0 0 22px;color:#111b2b">${escapeHtml(title)}</h1>${paragraphs.map((p) => `<p style="font-size:15px;line-height:1.7;margin:0 0 16px">${escapeHtml(p)}</p>`).join("")}${action ? `<p style="margin:26px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#eac46c;color:#172235;padding:14px 22px;border-radius:7px;font-weight:bold;text-decoration:none">${escapeHtml(action.label)}</a></p>` : ""}</td></tr><tr><td style="padding:18px 30px;border-top:1px solid #dbe2ea;color:#64748b;font-size:12px;line-height:1.6">${escapeHtml(brand)}<br>${footer.length ? footer.map((l) => escapeHtml(l)).join("<br>") : "Automated notification."}</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}
