self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = typeof payload.title === "string" && payload.title.trim()
    ? payload.title
    : "Buddy Class";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "Você tem uma nova atualização.",
    icon: "/buddy-icon-512.png?v=7",
    badge: "/buddy-icon-192.png?v=7",
    tag: typeof payload.tag === "string" ? payload.tag : "buddy-class-notification",
    renotify: false,
    data: {
      url: typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data && event.notification.data.url
      ? event.notification.data.url
      : "/",
    self.location.origin,
  );

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
