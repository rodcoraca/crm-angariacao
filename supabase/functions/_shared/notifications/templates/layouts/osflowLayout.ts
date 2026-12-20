type OsflowLayoutPayload = {
  preheader?: string;
  title: string;
  children: string;
};

const OSFLOW_PRIMARY = "#ea6a16";
const OSFLOW_PRIMARY_DARK = "#c94f0c";
const OSFLOW_BACKGROUND = "#faf8f5";
const OSFLOW_LOGO = "https://osflow.pt/logo-email.png";
const OSFLOW_WEBSITE = "https://osflow.pt";
const OSFLOW_HEADLINE = "Menos tempo a gerir.<br />Mais tempo a vender.";

export function buildOsflowEmailLayout({
  preheader = "OSFlow",
  title,
  children
}: OsflowLayoutPayload) {
  return `<!doctype html>
<html lang="pt-PT">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="x-ua-compatible" content="ie=edge" />
    <title>${title}</title>
    <style>
      @media only screen and (max-width: 640px) {
        .osflow-card { width: 100% !important; border-radius: 0 !important; }
        .osflow-content { padding: 28px 22px !important; }
        .osflow-header { padding: 12px 22px 10px !important; }
        .osflow-logo { width: 120px !important; max-width: 120px !important; }
        .osflow-button { width: 100% !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background:${OSFLOW_BACKGROUND}; font-family:Arial, Helvetica, sans-serif; color:#172033; -webkit-text-size-adjust:100%; text-size-adjust:100%;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent; line-height:1px; font-size:1px;">
      ${preheader}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; background:${OSFLOW_BACKGROUND}; margin:0; padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" class="osflow-card" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px; max-width:600px; background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #f1dfd2; box-shadow:0 18px 42px rgba(90,54,31,0.10);">
            <tr>
              <td class="osflow-header" align="center" style="background:#fff7ed; padding:14px 34px 12px; border-bottom:2px solid ${OSFLOW_PRIMARY};">
                <img class="osflow-logo" src="${OSFLOW_LOGO}" width="140" alt="OSFlow" style="display:block; width:140px; max-width:140px; height:auto; border:0; margin:0 auto;" />
                <div style="width:32px; height:2px; background:${OSFLOW_PRIMARY}; border-radius:999px; margin:8px auto 6px;"></div>
                <div style="font-size:12px; line-height:1.35; font-weight:600; color:${OSFLOW_PRIMARY_DARK}; text-align:center;">
                  ${OSFLOW_HEADLINE}
                </div>
              </td>
            </tr>
            <tr>
              <td class="osflow-content" style="padding:38px 42px 34px; background:#ffffff;">
                ${children}
              </td>
            </tr>
            <tr>
              <td style="padding:22px 42px 26px; background:#faf8f5; border-top:1px solid #f1dfd2; text-align:center;">
                <p style="margin:0 0 6px; font-size:13px; line-height:1.5; font-weight:700; color:${OSFLOW_PRIMARY_DARK};">Equipa OSFlow</p>
                <p style="margin:0 0 10px; font-size:12px; line-height:1.5; color:#6f665f;">Menos tempo a gerir.<br />Mais tempo a vender.</p>
                <p style="margin:0 0 8px; font-size:12px; line-height:1.5;"><a href="${OSFLOW_WEBSITE}" style="color:${OSFLOW_PRIMARY_DARK}; text-decoration:underline;">osflow.pt</a></p>
                <p style="margin:0; font-size:12px; line-height:1.5; color:#7b8794;">&copy; OSFlow</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
