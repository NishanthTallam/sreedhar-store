// lib/mailer.ts
import nodemailer from "nodemailer";

// ----------------------------------------------------------------------
// SMTP TRANSPORT
// ----------------------------------------------------------------------

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  requireTLS: true,
  tls: { rejectUnauthorized: false },
});

interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
}

// ----------------------------------------------------------------------
// BRAND
//
// IMPORTANT: Email clients cannot access local Windows paths.
// The logo must be reachable through a public HTTPS URL.
// ----------------------------------------------------------------------

const STORE_NAME = "Sreedhar Store";
const STORE_ADDRESS = "Bukkapatnam, Puttaparthi, Andhra Pradesh";
const STORE_EMAIL = "tallamnishanth@gmail.com";
const STORE_PHONE = "+91 7989102722";
const STORE_URL = "https://sreedhar-store.vercel.app";
const STORE_LOGO_URL = `${STORE_URL}/Sreedhar-store.svg`;

const BRAND_GREEN = "#16A34A";
const BRAND_DARK = "#15803D";
const BRAND_DEEP = "#166534";
const BRAND_LIGHT = "#F0FDF4";

const TEXT_PRIMARY = "#111827";
const TEXT_SECONDARY = "#4B5563";
const TEXT_MUTED = "#6B7280";
const BORDER = "#E5E7EB";
const PAGE_BG = "#F8FAFC";
const WHITE = "#FFFFFF";

// ----------------------------------------------------------------------
// HELPERS
// ----------------------------------------------------------------------

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Email-safe CTA button.
 * Uses a table layout for reliable rendering across Gmail, Outlook,
 * Apple Mail and mobile email clients.
 */
function getCtaButton(href: string, text: string) {
  const safeHref = escapeHtml(href);
  const safeText = escapeHtml(text);

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto;">
      <tr>
        <td align="center" style="border-radius: 10px; background-color: ${BRAND_GREEN};">
          <a
            href="${safeHref}"
            target="_blank"
            rel="noopener noreferrer"
            style="
              display: inline-block;
              padding: 14px 28px;
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
              font-size: 15px;
              line-height: 20px;
              font-weight: 700;
              color: ${WHITE};
              text-decoration: none;
              border-radius: 10px;
              text-align: center;
              border: 1px solid ${BRAND_GREEN};
              mso-padding-alt: 14px 28px;
            "
          >
            ${safeText}
          </a>
        </td>
      </tr>
    </table>

    <p style="
      margin: 14px 0 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px;
      line-height: 17px;
      color: ${TEXT_MUTED};
      text-align: center;
    ">
      If the button doesn't work, copy and paste this link into your browser:<br>
      <a href="${safeHref}" style="color: ${BRAND_GREEN}; text-decoration: underline; word-break: break-all;">
        ${safeHref}
      </a>
    </p>
  `;
}

function getInfoCard(
  rows: Array<{ label: string; value: string }>,
  options?: { accent?: string; background?: string }
) {
  const accent = options?.accent || BRAND_GREEN;
  const background = options?.background || BRAND_LIGHT;

  return `
    <table
      role="presentation"
      cellspacing="0"
      cellpadding="0"
      border="0"
      width="100%"
      style="border-collapse: separate; border-spacing: 0; margin: 20px 0; background-color: ${background}; border: 1px solid ${BORDER}; border-radius: 12px;"
    >
      <tr>
        <td style="padding: 4px 18px; border-left: 4px solid ${accent}; border-radius: 12px 0 0 12px;">
          ${rows
            .map(
              (row, index) => `
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                  <tr>
                    <td style="
                      padding: ${index === 0 ? "12px 0 7px" : "7px 0"};
                      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size: 13px;
                      line-height: 19px;
                      color: ${TEXT_MUTED};
                    ">
                      ${escapeHtml(row.label)}
                    </td>
                    <td align="right" style="
                      padding: ${index === 0 ? "12px 0 7px" : "7px 0"};
                      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size: 14px;
                      line-height: 19px;
                      font-weight: 700;
                      color: ${TEXT_PRIMARY};
                    ">
                      ${escapeHtml(row.value)}
                    </td>
                  </tr>
                </table>
              `
            )
            .join("")}
        </td>
      </tr>
    </table>
  `;
}

function getCodeCard(code: string) {
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0;">
      <tr>
        <td align="center" style="
          background-color: ${BRAND_LIGHT};
          border: 1px dashed ${BRAND_GREEN};
          border-radius: 12px;
          padding: 22px 16px;
        ">
          <div style="
            font-family: 'Courier New', Courier, monospace;
            font-size: 30px;
            line-height: 38px;
            font-weight: 700;
            letter-spacing: 7px;
            color: ${BRAND_DEEP};
          ">
            ${escapeHtml(code)}
          </div>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Modern, reusable email shell.
 * Table-based markup is intentional for maximum email-client compatibility.
 */
function getBaseEmailTemplate(title: string, content: string, ctaHtml?: string) {
  const safeTitle = escapeHtml(title);
  const year = new Date().getFullYear();

  return `
    <!DOCTYPE html>
    <html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <meta name="x-apple-disable-message-reformatting">
        <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
        <title>${safeTitle}</title>

        <!--[if mso]>
        <noscript>
          <xml>
            <o:OfficeDocumentSettings>
              <o:PixelsPerInch>96</o:PixelsPerInch>
            </o:OfficeDocumentSettings>
          </xml>
        </noscript>
        <![endif]-->

        <style>
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
          }

          body {
            background-color: ${PAGE_BG};
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          }

          table, td {
            mso-table-lspace: 0pt;
            mso-table-rspace: 0pt;
          }

          table {
            border-collapse: collapse;
          }

          img {
            -ms-interpolation-mode: bicubic;
            border: 0;
            height: auto;
            line-height: 100%;
            outline: none;
            text-decoration: none;
          }

          a {
            color: ${BRAND_GREEN};
          }

          a[x-apple-data-detectors] {
            color: inherit !important;
            text-decoration: none !important;
            font-size: inherit !important;
            font-family: inherit !important;
            font-weight: inherit !important;
            line-height: inherit !important;
          }

          .email-container {
            width: 600px;
            max-width: 600px;
          }

          .content-padding {
            padding-left: 44px;
            padding-right: 44px;
          }

          .header-padding {
            padding: 30px 44px;
          }

          @media only screen and (max-width: 620px) {
            .email-container {
              width: 100% !important;
              max-width: 100% !important;
            }

            .outer-padding {
              padding: 12px !important;
            }

            .content-padding {
              padding-left: 24px !important;
              padding-right: 24px !important;
            }

            .header-padding {
              padding: 26px 24px !important;
            }

            .mobile-title {
              font-size: 25px !important;
              line-height: 32px !important;
            }
          }
        </style>
      </head>

      <body style="margin:0; padding:0; background-color:${PAGE_BG};">
        <!-- Preview text -->
        <div style="
          display:none;
          font-size:1px;
          line-height:1px;
          max-height:0;
          max-width:0;
          opacity:0;
          overflow:hidden;
          mso-hide:all;
        ">
          ${safeTitle} · ${STORE_NAME}
        </div>

        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color:${PAGE_BG};">
          <tr>
            <td align="center" class="outer-padding" style="padding:28px 16px;">

              <!-- Main card -->
              <table
                role="presentation"
                cellspacing="0"
                cellpadding="0"
                border="0"
                width="600"
                class="email-container"
                style="
                  width:600px;
                  max-width:600px;
                  background-color:${WHITE};
                  border:1px solid ${BORDER};
                  border-radius:16px;
                  overflow:hidden;
                "
              >

                <!-- Header -->
                <tr>
                  <td
                    class="header-padding"
                    style="
                      padding:30px 44px;
                      background-color:${BRAND_GREEN};
                      text-align:center;
                    "
                  >
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                      <tr>
                        <td align="center" style="padding-bottom:10px;">
                          <div style="
                             width:64px;
                             height:64px;
                             line-height:64px;
                             margin:0 auto;
                             background-color:${WHITE};
                             border-radius:14px;
                             text-align:center;
                             overflow:hidden;
                             padding:6px;
                             box-sizing:border-box;
                          ">
                            <img
                              src="${STORE_LOGO_URL}"
                              width="52"
                              height="52"
                              alt="${STORE_NAME} logo"
                              style="
                                display:block;
                                width:52px;
                                height:52px;
                                object-fit:contain;
                                margin:0 auto;
                                border:0;
                                outline:none;
                                text-decoration:none;
                              "
                            >
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td align="center">
                          <div style="
                            font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                            font-size:23px;
                            line-height:29px;
                            font-weight:800;
                            letter-spacing:-0.4px;
                            color:${WHITE};
                          ">
                            ${STORE_NAME}
                          </div>
                          <div style="
                            margin-top:4px;
                            font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                            font-size:11px;
                            line-height:16px;
                            font-weight:600;
                            letter-spacing:1.5px;
                            text-transform:uppercase;
                            color:#DCFCE7;
                          ">
                            Fresh · Trusted · Local
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Green accent -->
                <tr>
                  <td style="height:4px; background-color:${BRAND_DEEP}; font-size:0; line-height:0;">
                    &nbsp;
                  </td>
                </tr>

                <!-- Content -->
                <tr>
                  <td class="content-padding" style="padding-top:38px; padding-bottom:10px;">
                    <h1
                      class="mobile-title"
                      style="
                        margin:0 0 20px;
                        font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                        font-size:27px;
                        line-height:35px;
                        font-weight:750;
                        letter-spacing:-0.6px;
                        color:${TEXT_PRIMARY};
                      "
                    >
                      ${safeTitle}
                    </h1>

                    <div style="
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:15px;
                      line-height:25px;
                      color:${TEXT_SECONDARY};
                    ">
                      ${content}
                    </div>
                  </td>
                </tr>

                <!-- CTA -->
                ${
                  ctaHtml
                    ? `
                    <tr>
                      <td class="content-padding" style="padding-top:18px; padding-bottom:30px;">
                        ${ctaHtml}
                      </td>
                    </tr>
                    `
                    : ""
                }

                <!-- Sign off -->
                <tr>
                  <td class="content-padding" style="padding-top:8px; padding-bottom:32px;">
                    <p style="
                      margin:0;
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:14px;
                      line-height:22px;
                      color:${TEXT_SECONDARY};
                    ">
                      Best regards,<br>
                      <strong style="color:${TEXT_PRIMARY};">${STORE_NAME} Team</strong>
                    </p>
                  </td>
                </tr>

                <!-- Footer divider -->
                <tr>
                  <td style="padding:0 44px;">
                    <div style="height:1px; background-color:${BORDER}; font-size:0; line-height:0;">
                      &nbsp;
                    </div>
                  </td>
                </tr>

                <!-- Footer -->
                <tr>
                  <td class="content-padding" style="padding-top:26px; padding-bottom:30px; text-align:center;">

                    <div style="
                      margin-bottom:7px;
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:14px;
                      line-height:20px;
                      font-weight:700;
                      color:${TEXT_PRIMARY};
                    ">
                      ${STORE_NAME}
                    </div>

                    <div style="
                      margin-bottom:14px;
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:12px;
                      line-height:19px;
                      color:${TEXT_MUTED};
                    ">
                      ${STORE_ADDRESS}
                    </div>

                    <div style="
                      margin-bottom:16px;
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:12px;
                      line-height:19px;
                      color:${TEXT_MUTED};
                    ">
                      <a href="mailto:${STORE_EMAIL}" style="color:${BRAND_GREEN}; text-decoration:none;">
                        ${STORE_EMAIL}
                      </a>
                      <span style="color:${BORDER}; padding:0 6px;">·</span>
                      <a href="tel:${STORE_PHONE.replace(/\s/g, "")}" style="color:${BRAND_GREEN}; text-decoration:none;">
                        ${STORE_PHONE}
                      </a>
                    </div>

                    <div style="
                      margin-bottom:15px;
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:12px;
                      line-height:18px;
                    ">
                      <a href="${STORE_URL}" target="_blank" style="color:${BRAND_GREEN}; text-decoration:none; font-weight:600;">
                        Visit Sreedhar Store
                      </a>
                    </div>

                    <div style="
                      font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      font-size:11px;
                      line-height:17px;
                      color:#9CA3AF;
                    ">
                      © ${year} ${STORE_NAME}. All rights reserved.
                    </div>

                  </td>
                </tr>

              </table>
              <!-- /Main card -->

            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

// ----------------------------------------------------------------------
// SEND MAIL
// ----------------------------------------------------------------------

export async function sendMail({ to, subject, html }: SendMailOptions) {
  const from = process.env.SMTP_FROM_EMAIL || "noreply@sreedharstore.com";

  try {
    const info = await transporter.sendMail({
      from: `"${STORE_NAME}" <${from}>`,
      to,
      subject,
      html,
    });

    console.log(`[Mailer] Email sent to ${to}: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[Mailer] Failed to send email to ${to}:`, error);
    return { success: false, error };
  }
}

// ----------------------------------------------------------------------
// SMTP HEALTH CHECK
// ----------------------------------------------------------------------

export async function verifyMailerConnection() {
  try {
    await transporter.verify();
    console.log("[Mailer] SMTP connection verified");
    return true;
  } catch (error) {
    console.error("[Mailer] SMTP connection failed:", error);
    return false;
  }
}

// ----------------------------------------------------------------------
// TRANSACTIONAL EMAIL TEMPLATES
// ----------------------------------------------------------------------

export async function sendWelcomeEmail(to: string, name: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      Welcome to ${STORE_NAME}! We're happy to have you with us.
    </p>
    <p style="margin:0;">
      Discover quality groceries and everyday essentials, with a simple shopping experience built around you.
    </p>
  `;

  const cta = getCtaButton(`${STORE_URL}/shop`, "Start Shopping");

  return sendMail({
    to,
    subject: `Welcome to ${STORE_NAME}!`,
    html: getBaseEmailTemplate("Welcome to Sreedhar Store", content, cta),
  });
}

export async function sendEmailVerification(to: string, name: string, verifyUrl: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      Please verify your email address to complete your registration and unlock all features of your ${STORE_NAME} account.
    </p>
    <p style="margin:0;">
      This verification link will expire in <strong style="color:${TEXT_PRIMARY};">24 hours</strong>.
    </p>
  `;

  const cta = getCtaButton(verifyUrl, "Verify Email Address");

  return sendMail({
    to,
    subject: "Verify Your Email",
    html: getBaseEmailTemplate("Verify Your Email", content, cta),
  });
}

export async function sendOtpVerification(to: string, name: string, otpCode: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      Use the verification code below to continue:
    </p>

    ${getCodeCard(otpCode)}

    <p style="margin:0;">
      This code is for your account verification. <strong style="color:${TEXT_PRIMARY};">Do not share it with anyone.</strong>
    </p>
  `;

  return sendMail({
    to,
    subject: "Your Verification Code",
    html: getBaseEmailTemplate("Verification Code", content),
  });
}

export async function sendPasswordReset(to: string, name: string, resetUrl: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      We received a request to reset your ${STORE_NAME} account password.
    </p>
    <p style="margin:0;">
      If you didn't make this request, you can safely ignore this email.
    </p>
  `;

  const cta = getCtaButton(resetUrl, "Reset Password");

  return sendMail({
    to,
    subject: "Reset Your Password",
    html: getBaseEmailTemplate("Password Reset Request", content, cta),
  });
}

export async function sendPasswordChanged(to: string, name: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      Your password has been successfully updated.
    </p>
    ${getInfoCard([
      { label: "Account security", value: "Password updated" },
    ])}
    <p style="margin:0;">
      If you did not make this change, please contact our support team immediately.
    </p>
  `;

  return sendMail({
    to,
    subject: "Password Updated Successfully",
    html: getBaseEmailTemplate("Password Updated", content),
  });
}

export async function sendAccountCreated(to: string, name: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      Your ${STORE_NAME} account has been successfully created by an administrator.
    </p>
    <p style="margin:0;">
      You can now log in and manage your profile.
    </p>
  `;

  const cta = getCtaButton(`${STORE_URL}/login`, "Log In Now");

  return sendMail({
    to,
    subject: "Your Account is Ready",
    html: getBaseEmailTemplate("Account Created", content, cta),
  });
}

export async function sendProfileUpdated(to: string, name: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0;">
      Your profile information has been successfully updated.
    </p>
  `;

  return sendMail({
    to,
    subject: "Profile Updated",
    html: getBaseEmailTemplate("Profile Updated", content),
  });
}

export async function sendOrderConfirmation(
  to: string,
  name: string,
  orderNumber: string,
  amount: string
) {
  const safeName = escapeHtml(name);
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeAmount = escapeHtml(amount);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      Thank you for your order! We've received it and are getting it ready for you.
    </p>

    ${getInfoCard([
      { label: "Order number", value: `#${safeOrderNumber}` },
      { label: "Total amount", value: `₹${safeAmount}` },
    ])}

    <p style="margin:0;">
      We'll notify you when your order status changes.
    </p>
  `;

  const cta = getCtaButton(
    `${STORE_URL}/account/orders/${encodeURIComponent(orderNumber)}`,
    "View Order Status"
  );

  return sendMail({
    to,
    subject: `Order Confirmation - #${orderNumber}`,
    html: getBaseEmailTemplate("Order Confirmed", content, cta),
  });
}

export async function sendOrderStatusEmail(
  to: string,
  orderNumber: string,
  status: string,
  customerName: string
) {
  const safeName = escapeHtml(customerName);
  const safeOrderNumber = escapeHtml(orderNumber);
  const formattedStatus = status.replace(/_/g, " ");
  const safeStatus = escapeHtml(formattedStatus.toUpperCase());

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0;">
      Your order <strong style="color:${TEXT_PRIMARY};">#${safeOrderNumber}</strong> has been updated.
    </p>

    ${getInfoCard([
      { label: "Order number", value: `#${safeOrderNumber}` },
      { label: "New status", value: safeStatus },
    ])}
  `;

  const cta = getCtaButton(
    `${STORE_URL}/account/orders/${encodeURIComponent(orderNumber)}`,
    "Track Order"
  );

  return sendMail({
    to,
    subject: `Order Update: #${orderNumber} is now ${formattedStatus}`,
    html: getBaseEmailTemplate("Order Status Update", content, cta),
  });
}

export async function sendOrderCancelled(to: string, name: string, orderNumber: string) {
  const safeName = escapeHtml(name);
  const safeOrderNumber = escapeHtml(orderNumber);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      Your order <strong style="color:${TEXT_PRIMARY};">#${safeOrderNumber}</strong> has been successfully cancelled as requested.
    </p>

    ${getInfoCard(
      [
        { label: "Order number", value: `#${safeOrderNumber}` },
        { label: "Status", value: "Cancelled" },
      ],
      { accent: "#DC2626", background: "#FEF2F2" }
    )}

    <p style="margin:0 0 14px;">
      If you paid online, your refund will be processed within <strong style="color:${TEXT_PRIMARY};">5–7 business days</strong> to your original payment method.
    </p>

    <p style="margin:0;">
      If you have any questions, feel free to reach out to our support team.
    </p>
  `;

  const cta = getCtaButton(`${STORE_URL}/account/orders`, "View My Orders");

  return sendMail({
    to,
    subject: `Order Cancelled - #${orderNumber}`,
    html: getBaseEmailTemplate("Order Cancelled", content, cta),
  });
}

export async function sendRefundInitiated(
  to: string,
  name: string,
  orderNumber: string,
  amount: string
) {
  const safeName = escapeHtml(name);
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeAmount = escapeHtml(amount);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      We've initiated your refund.
    </p>

    ${getInfoCard([
      { label: "Order number", value: `#${safeOrderNumber}` },
      { label: "Refund amount", value: `₹${safeAmount}` },
      { label: "Expected processing", value: "5–7 business days" },
    ])}

    <p style="margin:0;">
      The amount will be returned to your original payment method.
    </p>
  `;

  return sendMail({
    to,
    subject: `Refund Initiated for Order #${orderNumber}`,
    html: getBaseEmailTemplate("Refund Initiated", content),
  });
}

export async function sendRefundCompleted(
  to: string,
  name: string,
  orderNumber: string,
  amount: string
) {
  const safeName = escapeHtml(name);
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeAmount = escapeHtml(amount);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      Your refund has been successfully completed.
    </p>

    ${getInfoCard([
      { label: "Order number", value: `#${safeOrderNumber}` },
      { label: "Refund amount", value: `₹${safeAmount}` },
      { label: "Status", value: "Completed" },
    ])}

    <p style="margin:0;">
      Thank you for shopping with ${STORE_NAME}.
    </p>
  `;

  return sendMail({
    to,
    subject: `Refund Completed for Order #${orderNumber}`,
    html: getBaseEmailTemplate("Refund Completed", content),
  });
}

export async function sendInvoiceEmail(
  to: string,
  name: string,
  orderNumber: string,
  invoiceUrl: string
) {
  const safeName = escapeHtml(name);
  const safeOrderNumber = escapeHtml(orderNumber);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0;">
      Your invoice for order <strong style="color:${TEXT_PRIMARY};">#${safeOrderNumber}</strong> is ready to view and download.
    </p>
  `;

  const cta = getCtaButton(invoiceUrl, "Download Invoice");

  return sendMail({
    to,
    subject: `Your Invoice for Order #${orderNumber}`,
    html: getBaseEmailTemplate("Invoice Available", content, cta),
  });
}

export async function sendContactFormConfirmation(to: string, name: string) {
  const safeName = escapeHtml(name);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      We've successfully received your enquiry.
    </p>
    <p style="margin:0;">
      One of our support representatives will get back to you as soon as possible. Thank you for reaching out to us!
    </p>
  `;

  return sendMail({
    to,
    subject: "We received your message",
    html: getBaseEmailTemplate("Message Received", content),
  });
}

export async function sendAdminContactNotification(
  adminEmail: string,
  userName: string,
  message: string
) {
  const safeUserName = escapeHtml(userName);
  const safeMessage = escapeHtml(message);

  const content = `
    <p style="margin:0 0 14px;">
      A new contact enquiry has been submitted by <strong style="color:${TEXT_PRIMARY};">${safeUserName}</strong>.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin:20px 0;">
      <tr>
        <td style="
          background-color:${PAGE_BG};
          border:1px solid ${BORDER};
          border-left:4px solid ${BRAND_GREEN};
          border-radius:10px;
          padding:18px 20px;
          font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          font-size:14px;
          line-height:23px;
          color:${TEXT_SECONDARY};
        ">
          “${safeMessage}”
        </td>
      </tr>
    </table>
  `;

  const cta = getCtaButton(`${STORE_URL}/admin/enquiries`, "View Enquiries");

  return sendMail({
    to: adminEmail,
    subject: "New Contact Enquiry Received",
    html: getBaseEmailTemplate("New Enquiry", content, cta),
  });
}

export async function sendNewsletterSubscription(to: string) {
  const content = `
    <p style="margin:0 0 14px;">Hi there,</p>
    <p style="margin:0 0 14px;">
      Thank you for subscribing to our newsletter!
    </p>
    <p style="margin:0;">
      You'll be among the first to know about our latest products, exclusive offers and store updates.
    </p>
  `;

  const cta = getCtaButton(STORE_URL, "Explore Store");

  return sendMail({
    to,
    subject: `Welcome to the ${STORE_NAME} Newsletter!`,
    html: getBaseEmailTemplate("Subscription Confirmed", content, cta),
  });
}

export async function sendCouponReceived(
  to: string,
  name: string,
  couponCode: string,
  discountDesc: string
) {
  const safeName = escapeHtml(name);
  const safeDiscount = escapeHtml(discountDesc);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      We've got a special offer for you.
    </p>

    ${getInfoCard([
      { label: "Your offer", value: safeDiscount },
    ])}

    <p style="margin:0 0 4px; text-align:center; font-size:12px; color:${TEXT_MUTED};">
      COUPON CODE
    </p>

    ${getCodeCard(couponCode)}

    <p style="margin:0;">
      Apply this code at checkout to claim your discount.
    </p>
  `;

  const cta = getCtaButton(STORE_URL, "Shop Now");

  return sendMail({
    to,
    subject: "You received a special coupon!",
    html: getBaseEmailTemplate("A Special Offer for You", content, cta),
  });
}

export async function sendPromotionalOffer(
  to: string,
  title: string,
  description: string,
  url: string
) {
  const safeDescription = escapeHtml(description);

  const content = `
    <p style="margin:0;">
      ${safeDescription}
    </p>
  `;

  const cta = getCtaButton(url, "Check It Out");

  return sendMail({
    to,
    subject: title,
    html: getBaseEmailTemplate(title, content, cta),
  });
}

export async function sendLowStockAlert(
  adminEmail: string,
  productName: string,
  stock: number
) {
  const safeProductName = escapeHtml(productName);
  const safeStock = escapeHtml(String(stock));

  const content = `
    <p style="margin:0 0 14px;">Hello <strong style="color:${TEXT_PRIMARY};">Admin</strong>,</p>
    <p style="margin:0 0 4px;">
      The following product is running critically low on stock:
    </p>

    ${getInfoCard(
      [
        { label: "Product", value: safeProductName },
        { label: "Remaining stock", value: `${safeStock} units` },
      ],
      { accent: "#DC2626", background: "#FEF2F2" }
    )}

    <p style="margin:0;">
      Please restock this item soon to avoid an out-of-stock scenario.
    </p>
  `;

  const cta = getCtaButton(`${STORE_URL}/admin/inventory`, "Manage Inventory");

  return sendMail({
    to: adminEmail,
    subject: `Low Stock Alert: ${productName}`,
    html: getBaseEmailTemplate("Inventory Alert", content, cta),
  });
}

export async function sendPaymentSuccess(
  to: string,
  name: string,
  amount: string,
  transactionId: string
) {
  const safeName = escapeHtml(name);
  const safeAmount = escapeHtml(amount);
  const safeTransactionId = escapeHtml(transactionId);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 4px;">
      We successfully received your payment.
    </p>

    ${getInfoCard([
      { label: "Amount paid", value: `₹${safeAmount}` },
      { label: "Transaction ID", value: safeTransactionId },
      { label: "Payment status", value: "Successful" },
    ])}

    <p style="margin:0;">
      Thank you for your purchase.
    </p>
  `;

  return sendMail({
    to,
    subject: "Payment Successful",
    html: getBaseEmailTemplate("Payment Received", content),
  });
}

export async function sendPaymentFailed(
  to: string,
  name: string,
  orderNumber: string
) {
  const safeName = escapeHtml(name);
  const safeOrderNumber = escapeHtml(orderNumber);

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      Unfortunately, your recent payment attempt for order
      <strong style="color:${TEXT_PRIMARY};">#${safeOrderNumber}</strong> has failed.
    </p>

    ${getInfoCard(
      [
        { label: "Order number", value: `#${safeOrderNumber}` },
        { label: "Payment status", value: "Failed" },
      ],
      { accent: "#DC2626", background: "#FEF2F2" }
    )}

    <p style="margin:0;">
      Please try again or use a different payment method to complete your purchase.
    </p>
  `;

  const cta = getCtaButton(
    `${STORE_URL}/account/orders/${encodeURIComponent(orderNumber)}`,
    "Retry Payment"
  );

  return sendMail({
    to,
    subject: "Payment Failed",
    html: getBaseEmailTemplate("Payment Failed", content, cta),
  });
}

export async function sendEnquiryReplyEmail(params: {
  to: string;
  name: string;
  subject: string;
  originalMessage: string;
  adminReply: string;
}) {
  const safeName = escapeHtml(params.name);
  const safeSubject = escapeHtml(params.subject);
  const safeReplyHtml = escapeHtml(params.adminReply).replace(/\r?\n/g, "<br>");
  const safeOriginalHtml = escapeHtml(params.originalMessage).replace(/\r?\n/g, "<br>");

  const content = `
    <p style="margin:0 0 14px;">Hi <strong style="color:${TEXT_PRIMARY};">${safeName}</strong>,</p>
    <p style="margin:0 0 14px;">
      Thank you for contacting ${STORE_NAME}. Here is our response regarding
      <strong style="color:${TEXT_PRIMARY};">${safeSubject}</strong>:
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 18px 0;">
      <tr>
        <td style="
          background-color: ${BRAND_LIGHT};
          border: 1px solid #BBF7D0;
          border-left: 4px solid ${BRAND_GREEN};
          border-radius: 10px;
          padding: 16px 18px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          font-size: 14px;
          line-height: 22px;
          color: ${TEXT_PRIMARY};
        ">
          ${safeReplyHtml}
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 18px 0 0;">
      <tr>
        <td style="
          background-color: ${PAGE_BG};
          border: 1px solid ${BORDER};
          border-radius: 10px;
          padding: 14px 16px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          font-size: 13px;
          line-height: 20px;
          color: ${TEXT_MUTED};
        ">
          <div style="font-weight: 600; color: ${TEXT_SECONDARY}; margin-bottom: 6px;">Your original message:</div>
          ${safeOriginalHtml}
        </td>
      </tr>
    </table>

    <p style="margin:18px 0 0;">
      If you have any more questions, simply reply to this email or call us at
      <a href="tel:${STORE_PHONE.replace(/\s/g, "")}" style="color:${BRAND_GREEN}; text-decoration:none;">${STORE_PHONE}</a>.
    </p>
  `;

  return sendMail({
    to: params.to,
    subject: `Re: ${params.subject}`,
    html: getBaseEmailTemplate("Response to Your Enquiry", content),
  });
}
