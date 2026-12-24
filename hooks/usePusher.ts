"use client";

import { useEffect, useRef } from "react";
import Pusher from "pusher-js";

let pusherClient: Pusher | null = null;
const channelRefCounts = new Map<string, number>();

export function getPusherClient() {
  if (!pusherClient) {
    pusherClient = new Pusher(process.env.NEXT_PUBLIC_PUSHER_APP_KEY!, {
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER!,
      authEndpoint: "/api/pusher/auth",
    });
  }
  return pusherClient;
}

export function usePusher(
  channelName: string,
  eventName: string,
  callback: (data: unknown) => void
) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!channelName || !eventName) return;

    const pusher = getPusherClient();
    const count = channelRefCounts.get(channelName) ?? 0;
    const channel = count === 0 ? pusher.subscribe(channelName) : pusher.channel(channelName) ?? pusher.subscribe(channelName);
    channelRefCounts.set(channelName, count + 1);

    const handler = (data: unknown) => {
      callbackRef.current(data);
    };

    channel.bind(eventName, handler);

    return () => {
      channel.unbind(eventName, handler);
      const nextCount = (channelRefCounts.get(channelName) ?? 1) - 1;
      if (nextCount <= 0) {
        channelRefCounts.delete(channelName);
        pusher.unsubscribe(channelName);
      } else {
        channelRefCounts.set(channelName, nextCount);
      }
    };
  }, [channelName, eventName]);
}
