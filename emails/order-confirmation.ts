/**
 * Sreedhar Store - Order Confirmation Email
 * Modern Green / White / Black Email Template
 *
 * Logo:
 * https://sreedhar-store.vercel.app/Sreedhar-store.svg
 */

const STORE_NAME = "Sreedhar Store";
const STORE_URL = "https://sreedhar-store.vercel.app";
const STORE_LOGO_URL = `${STORE_URL}/Firefly_RemoveBackground.png`;

const STORE_ADDRESS = "Bukkapatnam, Puttaparthi, Andhra Pradesh";
const STORE_EMAIL = "tallamnishanth@gmail.com";
const STORE_PHONE = "+91 7989102722";

const BRAND_GREEN = "#16A34A";
const BRAND_DARK = "#15803D";
const BRAND_DEEP = "#166534";
const BRAND_LIGHT = "#F0FDF4";

const TEXT_PRIMARY = "#111827";
const TEXT_SECONDARY = "#4B5563";
const TEXT_MUTED = "#6B7280";

const BORDER = "#E5E7EB";
const PAGE_BG = "#F3F4F6";
const WHITE = "#FFFFFF";


/**
 * Escape HTML values before inserting customer/product data
 * into the email template.
 */
function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


/**
 * Format Indian currency.
 */
function formatCurrency(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}


/**
 * Generate the complete Order Confirmation Email.
 *
 * This function keeps the same parameters as your existing function,
 * so your current checkout/order code can continue using it.
 */
export function generateOrderConfirmationEmail(
  orderNumber: string,
  customerName: string,
  items: any[],
  totalAmount: number
): string {
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeCustomerName = escapeHtml(customerName);

  /**
   * Generate order item rows.
   */
  const itemsHtml = (items || [])
    .map((item) => {
      const name = escapeHtml(item?.name || "Product");
      const variant = escapeHtml(item?.variantLabel || "");
      const quantity = Number(item?.quantity || 0);
      const price = Number(item?.price || 0);

      return `
        <tr>
          <td
            style="
              padding:18px 16px;
              border-bottom:1px solid ${BORDER};
              vertical-align:top;
            "
          >
            <div
              style="
                font-family:Arial,Helvetica,sans-serif;
                font-size:15px;
                line-height:22px;
                font-weight:700;
                color:${TEXT_PRIMARY};
              "
            >
              ${name}
            </div>

            ${
              variant
                ? `
                  <div
                    style="
                      margin-top:4px;
                      font-family:Arial,Helvetica,sans-serif;
                      font-size:13px;
                      line-height:18px;
                      color:${TEXT_MUTED};
                    "
                  >
                    ${variant}
                  </div>
                `
                : ""
            }
          </td>

          <td
            style="
              padding:18px 12px;
              border-bottom:1px solid ${BORDER};
              text-align:center;
              vertical-align:top;
              white-space:nowrap;
            "
          >
            <span
              style="
                display:inline-block;
                min-width:28px;
                padding:5px 8px;
                border-radius:6px;
                background:${BRAND_LIGHT};
                color:${BRAND_DEEP};
                font-family:Arial,Helvetica,sans-serif;
                font-size:13px;
                font-weight:700;
              "
            >
              ${quantity}
            </span>
          </td>

          <td
            style="
              padding:18px 16px;
              border-bottom:1px solid ${BORDER};
              text-align:right;
              vertical-align:top;
              white-space:nowrap;
            "
          >
            <span
              style="
                font-family:Arial,Helvetica,sans-serif;
                font-size:15px;
                line-height:22px;
                font-weight:700;
                color:${TEXT_PRIMARY};
              "
            >
              ${formatCurrency(price)}
            </span>
          </td>
        </tr>
      `;
    })
    .join("");


  /**
   * If there are no products for some reason,
   * show a safe fallback instead of an empty table.
   */
  const safeItemsHtml =
    itemsHtml ||
    `
      <tr>
        <td
          colspan="3"
          style="
            padding:24px;
            text-align:center;
            color:${TEXT_MUTED};
            font-family:Arial,Helvetica,sans-serif;
            font-size:14px;
          "
        >
          Order details are currently unavailable.
        </td>
      </tr>
    `;


  /**
   * Complete email.
   *
   * Table-based layout is intentionally used because it has
   * better compatibility with Gmail, Outlook, Apple Mail, etc.
   */
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">

  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
  >

  <meta
    http-equiv="X-UA-Compatible"
    content="IE=edge"
  >

  <title>Order Confirmation - ${safeOrderNumber}</title>

  <style>
    @media only screen and (max-width: 600px) {

      .email-wrapper {
        padding: 10px !important;
      }

      .email-container {
        width: 100% !important;
        border-radius: 12px !important;
      }

      .header-padding {
        padding: 30px 20px !important;
      }

      .content-padding {
        padding: 28px 20px !important;
      }

      .footer-padding {
        padding: 28px 20px !important;
      }

      .mobile-text-center {
        text-align: center !important;
      }

      .order-table th,
      .order-table td {
        padding-left: 10px !important;
        padding-right: 10px !important;
      }

      .product-name {
        font-size: 14px !important;
      }

      .hide-mobile {
        display: none !important;
      }
    }
  </style>
</head>


<body
  style="
    margin:0;
    padding:0;
    width:100%;
    background:${PAGE_BG};
    font-family:Arial,Helvetica,sans-serif;
  "
>

  <!-- Preheader -->
  <div
    style="
      display:none;
      max-height:0;
      overflow:hidden;
      opacity:0;
      color:transparent;
      font-size:1px;
      line-height:1px;
    "
  >
    Your Sreedhar Store order ${safeOrderNumber} has been placed successfully.
  </div>


  <!-- Main Background -->
  <table
    role="presentation"
    width="100%"
    cellpadding="0"
    cellspacing="0"
    border="0"
    style="
      width:100%;
      background:${PAGE_BG};
      margin:0;
      padding:0;
    "
  >

    <tr>
      <td
        align="center"
        class="email-wrapper"
        style="
          padding:30px 15px;
        "
      >

        <!-- Email Container -->
        <table
          role="presentation"
          width="680"
          cellpadding="0"
          cellspacing="0"
          border="0"
          class="email-container"
          style="
            width:100%;
            max-width:680px;
            background:${WHITE};
            border-radius:16px;
            overflow:hidden;
            box-shadow:0 8px 30px rgba(15,23,42,0.08);
          "
        >

          <!-- ========================================= -->
          <!-- HEADER -->
          <!-- ========================================= -->

          <tr>
            <td
              class="header-padding"
              align="center"
              style="
                padding:34px 30px 32px;
                background:${BRAND_GREEN};
                background:linear-gradient(
                  135deg,
                  ${BRAND_DEEP} 0%,
                  ${BRAND_GREEN} 100%
                );
              "
            >

              <!-- Logo -->
              <table
                role="presentation"
                cellpadding="0"
                cellspacing="0"
                border="0"
                align="center"
              >
                <tr>
                  <td
                    align="center"
                    valign="middle"
                    style="
                      width:76px;
                      height:76px;
                      background:${WHITE};
                      border-radius:18px;
                      padding:7px;
                    "
                  >
                    <img
                      src="${STORE_LOGO_URL}"
                      width="62"
                      height="62"
                      alt="${STORE_NAME} Logo"
                      style="
                        display:block;
                        width:62px;
                        height:62px;
                        object-fit:contain;
                        border:0;
                        outline:none;
                        text-decoration:none;
                        margin:0 auto;
                      "
                    >
                  </td>
                </tr>
              </table>


              <!-- Store Name -->
              <div
                style="
                  margin-top:15px;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:25px;
                  line-height:32px;
                  font-weight:800;
                  color:${WHITE};
                  letter-spacing:-0.3px;
                "
              >
                ${STORE_NAME}
              </div>


              <!-- Tagline -->
              <div
                style="
                  margin-top:5px;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:13px;
                  line-height:20px;
                  color:#DCFCE7;
                  letter-spacing:0.6px;
                "
              >
                FRESH&nbsp;&nbsp;·&nbsp;&nbsp;TRUSTED&nbsp;&nbsp;·&nbsp;&nbsp;LOCAL
              </div>

            </td>
          </tr>


          <!-- Green Accent -->
          <tr>
            <td
              style="
                height:5px;
                background:#BBF7D0;
                font-size:0;
                line-height:0;
              "
            >
              &nbsp;
            </td>
          </tr>


          <!-- ========================================= -->
          <!-- CONTENT -->
          <!-- ========================================= -->

          <tr>
            <td
              class="content-padding"
              style="
                padding:38px 32px 40px;
              "
            >

              <!-- Order Status -->
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
              >
                <tr>
                  <td
                    align="left"
                    class="mobile-text-center"
                  >

                    <div
                      style="
                        display:inline-block;
                        padding:7px 12px;
                        border-radius:999px;
                        background:${BRAND_LIGHT};
                        color:${BRAND_DEEP};
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:16px;
                        font-weight:800;
                        letter-spacing:0.5px;
                        text-transform:uppercase;
                      "
                    >
                      ✓ Order Confirmed
                    </div>

                  </td>
                </tr>
              </table>


              <!-- Heading -->
              <h1
                style="
                  margin:18px 0 0;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:30px;
                  line-height:38px;
                  font-weight:800;
                  color:${TEXT_PRIMARY};
                  letter-spacing:-0.7px;
                "
              >
                Your order is on its way!
              </h1>


              <!-- Greeting -->
              <p
                style="
                  margin:20px 0 0;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:16px;
                  line-height:26px;
                  color:${TEXT_SECONDARY};
                "
              >
                Hi <strong style="color:${TEXT_PRIMARY};">
                  ${safeCustomerName}
                </strong>,
              </p>


              <p
                style="
                  margin:10px 0 0;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:15px;
                  line-height:25px;
                  color:${TEXT_SECONDARY};
                "
              >
                Thank you for shopping with ${STORE_NAME}.
                We've received your order and our team is currently
                processing it.
              </p>


              <!-- ========================================= -->
              <!-- ORDER NUMBER CARD -->
              <!-- ========================================= -->

              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                style="
                  margin-top:28px;
                "
              >
                <tr>
                  <td
                    style="
                      padding:20px;
                      background:${BRAND_LIGHT};
                      border:1px solid #DCFCE7;
                      border-radius:12px;
                    "
                  >

                    <div
                      style="
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:18px;
                        font-weight:700;
                        color:${TEXT_MUTED};
                        text-transform:uppercase;
                        letter-spacing:0.5px;
                      "
                    >
                      Order Number
                    </div>

                    <div
                      style="
                        margin-top:5px;
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:20px;
                        line-height:28px;
                        font-weight:800;
                        color:${BRAND_DEEP};
                      "
                    >
                      #${safeOrderNumber}
                    </div>

                  </td>
                </tr>
              </table>


              <!-- ========================================= -->
              <!-- ORDER ITEMS -->
              <!-- ========================================= -->

              <div
                style="
                  margin-top:34px;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:17px;
                  line-height:24px;
                  font-weight:800;
                  color:${TEXT_PRIMARY};
                "
              >
                Order Summary
              </div>


              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                class="order-table"
                style="
                  width:100%;
                  margin-top:12px;
                  border:1px solid ${BORDER};
                  border-radius:12px;
                  overflow:hidden;
                  border-collapse:separate;
                  border-spacing:0;
                "
              >

                <!-- Table Header -->
                <thead>
                  <tr
                    style="
                      background:#F8FAFC;
                    "
                  >

                    <th
                      style="
                        padding:13px 16px;
                        text-align:left;
                        border-bottom:1px solid ${BORDER};
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:18px;
                        font-weight:800;
                        color:${TEXT_MUTED};
                        text-transform:uppercase;
                        letter-spacing:0.4px;
                      "
                    >
                      Item
                    </th>

                    <th
                      style="
                        padding:13px 12px;
                        text-align:center;
                        border-bottom:1px solid ${BORDER};
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:18px;
                        font-weight:800;
                        color:${TEXT_MUTED};
                        text-transform:uppercase;
                        letter-spacing:0.4px;
                        white-space:nowrap;
                      "
                    >
                      Qty
                    </th>

                    <th
                      style="
                        padding:13px 16px;
                        text-align:right;
                        border-bottom:1px solid ${BORDER};
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:18px;
                        font-weight:800;
                        color:${TEXT_MUTED};
                        text-transform:uppercase;
                        letter-spacing:0.4px;
                      "
                    >
                      Price
                    </th>

                  </tr>
                </thead>


                <!-- Items -->
                <tbody>
                  ${safeItemsHtml}
                </tbody>


                <!-- Total -->
                <tfoot>
                  <tr>
                    <td
                      colspan="2"
                      style="
                        padding:20px 16px;
                        text-align:right;
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:15px;
                        line-height:22px;
                        font-weight:700;
                        color:${TEXT_SECONDARY};
                      "
                    >
                      Total
                    </td>

                    <td
                      style="
                        padding:20px 16px;
                        text-align:right;
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:21px;
                        line-height:28px;
                        font-weight:800;
                        color:${BRAND_DEEP};
                        white-space:nowrap;
                      "
                    >
                      ${formatCurrency(totalAmount)}
                    </td>
                  </tr>
                </tfoot>

              </table>


              <!-- ========================================= -->
              <!-- CTA -->
              <!-- ========================================= -->

              <table
                role="presentation"
                cellpadding="0"
                cellspacing="0"
                border="0"
                align="center"
                style="
                  margin:32px auto 0;
                "
              >
                <tr>
                  <td
                    align="center"
                    bgcolor="${BRAND_GREEN}"
                    style="
                      border-radius:10px;
                      background:${BRAND_GREEN};
                    "
                  >
                    <a
                      href="${STORE_URL}"
                      target="_blank"
                      style="
                        display:inline-block;
                        padding:14px 28px;
                        border-radius:10px;
                        background:${BRAND_GREEN};
                        color:${WHITE};
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:14px;
                        line-height:20px;
                        font-weight:800;
                        text-decoration:none;
                      "
                    >
                      Continue Shopping&nbsp;&nbsp;→
                    </a>
                  </td>
                </tr>
              </table>


              <!-- ========================================= -->
              <!-- DELIVERY MESSAGE -->
              <!-- ========================================= -->

              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                style="
                  margin-top:30px;
                "
              >
                <tr>
                  <td
                    style="
                      padding:18px 20px;
                      border-left:4px solid ${BRAND_GREEN};
                      background:#F8FAFC;
                      border-radius:0 10px 10px 0;
                    "
                  >

                    <div
                      style="
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:14px;
                        line-height:22px;
                        font-weight:700;
                        color:${TEXT_PRIMARY};
                      "
                    >
                      What's next?
                    </div>

                    <div
                      style="
                        margin-top:5px;
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:13px;
                        line-height:21px;
                        color:${TEXT_SECONDARY};
                      "
                    >
                      You will receive another update when your
                      order is out for delivery.
                    </div>

                  </td>
                </tr>
              </table>


              <!-- Closing -->
              <p
                style="
                  margin:30px 0 0;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:14px;
                  line-height:23px;
                  color:${TEXT_SECONDARY};
                "
              >
                Thank you for choosing
                <strong style="color:${TEXT_PRIMARY};">
                  ${STORE_NAME}
                </strong>.
                We appreciate your business!
              </p>


            </td>
          </tr>


          <!-- ========================================= -->
          <!-- FOOTER -->
          <!-- ========================================= -->

          <tr>
            <td
              class="footer-padding"
              style="
                padding:30px 32px;
                background:${BRAND_DEEP};
              "
            >

              <!-- Footer Store -->
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
              >

                <tr>
                  <td
                    class="mobile-text-center"
                    style="
                      vertical-align:top;
                    "
                  >

                    <div
                      style="
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:18px;
                        line-height:25px;
                        font-weight:800;
                        color:${WHITE};
                      "
                    >
                      ${STORE_NAME}
                    </div>

                    <div
                      style="
                        margin-top:5px;
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:20px;
                        color:#BBF7D0;
                      "
                    >
                      Fresh · Trusted · Local
                    </div>

                  </td>
                </tr>

              </table>


              <!-- Divider -->
              <div
                style="
                  height:1px;
                  margin:22px 0;
                  background:rgba(255,255,255,0.18);
                  font-size:0;
                  line-height:0;
                "
              >
                &nbsp;
              </div>


              <!-- Contact -->
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
              >

                <tr>
                  <td
                    class="mobile-text-center"
                    style="
                      font-family:Arial,Helvetica,sans-serif;
                      font-size:12px;
                      line-height:20px;
                      color:#DCFCE7;
                    "
                  >

                    ${STORE_ADDRESS}

                    <br>

                    <a
                      href="mailto:${STORE_EMAIL}"
                      style="
                        color:#DCFCE7;
                        text-decoration:none;
                      "
                    >
                      ${STORE_EMAIL}
                    </a>

                    &nbsp;&nbsp;·&nbsp;&nbsp;

                    <a
                      href="tel:${STORE_PHONE.replace(/\s+/g, "")}"
                      style="
                        color:#DCFCE7;
                        text-decoration:none;
                      "
                    >
                      ${STORE_PHONE}
                    </a>

                  </td>
                </tr>

              </table>


              <!-- Website -->
              <table
                role="presentation"
                cellpadding="0"
                cellspacing="0"
                border="0"
                align="center"
                style="
                  margin:20px auto 0;
                "
              >
                <tr>
                  <td
                    align="center"
                  >
                    <a
                      href="${STORE_URL}"
                      target="_blank"
                      style="
                        font-family:Arial,Helvetica,sans-serif;
                        font-size:12px;
                        line-height:20px;
                        font-weight:700;
                        color:${WHITE};
                        text-decoration:none;
                      "
                    >
                      Visit ${STORE_NAME} →
                    </a>
                  </td>
                </tr>
              </table>


              <!-- Copyright -->
              <div
                style="
                  margin-top:20px;
                  text-align:center;
                  font-family:Arial,Helvetica,sans-serif;
                  font-size:11px;
                  line-height:18px;
                  color:#A7F3D0;
                "
              >
                © ${new Date().getFullYear()} ${STORE_NAME}.
                All rights reserved.
              </div>

            </td>
          </tr>

        </table>


        <!-- Email Disclaimer -->
        <div
          style="
            max-width:600px;
            margin:18px auto 0;
            padding:0 15px;
            text-align:center;
            font-family:Arial,Helvetica,sans-serif;
            font-size:11px;
            line-height:18px;
            color:#9CA3AF;
          "
        >
          This is an automated email regarding your order.
          Please do not reply directly to this message.
        </div>

      </td>
    </tr>

  </table>

</body>
</html>
  `;
}