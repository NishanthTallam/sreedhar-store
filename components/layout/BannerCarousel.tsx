"use client"

import * as React from "react"
import Image from "next/image"
import { cn } from "@/lib/utils"

interface Banner {
  id: string
  imageUrl: string
  title: string
  linkUrl?: string
}

interface BannerCarouselProps {
  banners: Banner[]
  className?: string
}

export function BannerCarousel({ banners, className }: BannerCarouselProps) {
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const [isPaused, setIsPaused] = React.useState(false)

  React.useEffect(() => {
    if (banners.length <= 1) return
    if (isPaused) return

    const matchMedia = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (matchMedia.matches) return

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % banners.length)
    }, 6000)

    return () => clearInterval(interval)
  }, [banners.length, isPaused])

  if (!banners.length) return null

  return (
    <div
      className={cn("relative w-full", className)}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
    >
      {banners.map((banner, index) => {
        const isActive = index === currentIndex
        const image = (
          <div className="relative w-full overflow-hidden rounded-[16px] lg:aspect-[16/5]">
            <Image
              src={banner.imageUrl}
              alt={banner.title}
              width={1024}
              height={320}
              sizes="(max-width: 1280px) 100vw, 1216px"
              className="block h-auto w-full object-contain object-center lg:h-full lg:object-cover"
              priority={index === 0}
              loading={index === 0 ? "eager" : "lazy"}
            />
          </div>
        )

        return (
          <div
            key={banner.id}
            className={cn("w-full", isActive ? "block" : "hidden")}
            aria-hidden={!isActive}
          >
            {banner.linkUrl ? (
              <a href={banner.linkUrl} className="block w-full">
                {image}
              </a>
            ) : (
              image
            )}
          </div>
        )
      })}

      {banners.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {banners.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrentIndex(i)}
              className={cn(
                "h-2 rounded-full transition-all",
                currentIndex === i
                  ? "w-5 bg-brand-500"
                  : "w-2 bg-neutral-300 hover:bg-neutral-400"
              )}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
