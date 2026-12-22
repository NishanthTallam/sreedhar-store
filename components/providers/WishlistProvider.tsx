"use client";

import React, { createContext, useContext, ReactNode, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { usePusher } from "@/hooks/usePusher";
import { useStore } from "@/store/useStore";

interface WishlistContextType {
  wishlistCount: number;
  wishlistData: any[];
  refreshWishlist: () => Promise<void>;
  isLoading: boolean;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const wishlistData = useStore((s) => s.wishlistData);

  const refreshWishlist = useCallback(async () => {
    if (!session?.user) return;
    await queryClient.invalidateQueries({ queryKey: ["wishlist"] });
  }, [queryClient, session?.user]);

  // Real-time synchronization via React Query (avoids duplicate mount fetches)
  usePusher(
    session ? `private-user-${session.user.id}` : "",
    "wishlist_updated",
    () => {
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    }
  );

  const wishlistCount = wishlistData?.length || 0;

  return (
    <WishlistContext.Provider
      value={{ wishlistCount, wishlistData, refreshWishlist, isLoading: false }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
