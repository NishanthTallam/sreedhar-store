"use client";

import React, { createContext, useContext, ReactNode, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { usePusher } from "@/hooks/usePusher";
import { useStore } from "@/store/useStore";

interface CartContextType {
  cartCount: number;
  cartData: any;
  refreshCart: () => Promise<void>;
  isLoading: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const cartData = useStore((s) => s.cartData);

  const refreshCart = useCallback(async () => {
    if (!session?.user) return;
    await queryClient.invalidateQueries({ queryKey: ["cart"] });
  }, [queryClient, session?.user]);

  // Real-time synchronization via React Query (avoids duplicate mount fetches)
  usePusher(
    session ? `private-user-${session.user.id}` : "",
    "cart_updated",
    () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    }
  );

  const cartCount = cartData?.items?.length || 0;

  return (
    <CartContext.Provider value={{ cartCount, cartData, refreshCart, isLoading: false }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
