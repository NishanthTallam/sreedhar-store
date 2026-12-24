import * as React from "react"
import Link from "next/link"

export function Footer() {
  return (
    <footer className="relative z-10 w-full border-t border-neutral-200 bg-neutral-50 pb-20 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-4">
            <h3 className="text-lg font-bold text-brand-700">Sreedhar Store</h3>
            <p className="text-sm text-neutral-600">
              Your neighborhood hypermarket, bringing fresh produce and household essentials right to your door.
            </p>
            <p className="text-sm font-semibold text-brand-600">Everything Below MRP</p>
          </div>
          
          <div className="flex flex-col gap-3">
            <h4 className="font-semibold text-neutral-900">Company</h4>
            <Link prefetch={false} href="/about-us" className="text-sm text-neutral-600 hover:text-brand-600">About Us</Link>
            <Link prefetch={false} href="/contact" className="text-sm text-neutral-600 hover:text-brand-600">Contact Us</Link>
            <Link prefetch={false} href="/policies/privacy" className="text-sm text-neutral-600 hover:text-brand-600">Privacy Policy</Link>
            <Link prefetch={false} href="/policies/terms" className="text-sm text-neutral-600 hover:text-brand-600">Terms & Conditions</Link>
            <Link prefetch={false} href="/policies/return" className="text-sm text-neutral-600 hover:text-brand-600">Return & Refund Policy</Link>
            <Link prefetch={false} href="/policies/cancellation" className="text-sm text-neutral-600 hover:text-brand-600">Cancellation Policy</Link>
            <Link prefetch={false} href="/policies/shipping" className="text-sm text-neutral-600 hover:text-brand-600">Shipping Policy</Link>
            <Link prefetch={false} href="/policies/faq" className="text-sm text-neutral-600 hover:text-brand-600">FAQ</Link>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="font-semibold text-neutral-900">Customer</h4>
            <Link prefetch={false} href="/account/orders" className="text-sm text-neutral-600 hover:text-brand-600">My Orders</Link>
            <Link prefetch={false} href="/account/wishlist" className="text-sm text-neutral-600 hover:text-brand-600">Wishlist</Link>
            <Link prefetch={false} href="/cart" className="text-sm text-neutral-600 hover:text-brand-600">Cart</Link>
            <Link prefetch={false} href="/account" className="text-sm text-neutral-600 hover:text-brand-600">My Account</Link>

            <h4 className="font-semibold text-neutral-900 mt-4">Support</h4>
            <Link prefetch={false} href="/help" className="text-sm text-neutral-600 hover:text-brand-600">Help Center</Link>
            <Link prefetch={false} href="/account/orders" className="text-sm text-neutral-600 hover:text-brand-600">Track Order</Link>
            <Link prefetch={false} href="/contact" className="text-sm text-neutral-600 hover:text-brand-600">Raise Complaint</Link>
          </div>

          <div className="flex flex-col gap-3 min-w-0">
            <h4 className="font-semibold text-neutral-900">Contact Information</h4>
            <p className="text-sm text-neutral-600"><strong>Store Name:</strong> Sreedhar Store</p>
            <p className="text-sm text-neutral-600"><strong>Location:</strong> Bukkapatnam, Puttaparthi, Andhra Pradesh</p>
            <p className="text-sm text-neutral-600 break-words">
              <strong>Email:</strong>{" "}
              <a href="mailto:tallamnishanth@gmail.com" className="hover:text-brand-600 break-all">
                tallamnishanth@gmail.com
              </a>
            </p>
            <p className="text-sm text-neutral-600">
              <strong>Phone:</strong>{" "}
              <a href="tel:+917989102722" className="hover:text-brand-600 whitespace-nowrap">
                +91 7989102722
              </a>
            </p>
            <p className="text-sm text-neutral-600">
              <strong>WhatsApp:</strong>{" "}
              <a href="https://wa.me/917989102722" target="_blank" rel="noopener noreferrer" className="hover:text-brand-600 whitespace-nowrap">
                +91 7989102722
              </a>
            </p>
            
            <div className="flex items-center gap-4 mt-2">
              <a
                href="https://wa.me/917989102722"
                target="_blank"
                rel="noopener noreferrer"
                className="text-neutral-500 hover:text-brand-600"
                aria-label="WhatsApp"
              >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
              </a>
              <a href="mailto:tallamnishanth@gmail.com" className="text-neutral-500 hover:text-brand-600" aria-label="Email">
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 12.713l11.985-8.71C23.518 2.457 21.905 1.5 20 1.5H4C2.095 1.5.482 2.457 0.015 4.003L12 12.713zm0 2.474L0 6.477V20.5c0 1.105.895 2 2 2h20c1.105 0 2-.895 2-2V6.477l-12 8.71z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
        <div className="mt-8 border-t border-neutral-200 pt-8 text-center md:flex md:items-center md:justify-between md:text-left">
          <p className="text-sm text-neutral-500">
            &copy; 2026 Sreedhar Store. All Rights Reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
