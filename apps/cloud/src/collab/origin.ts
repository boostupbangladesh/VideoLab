/** Browser origins allowed to call the API (CORS) and to open collaboration sockets. */
export function isAllowedOrigin(origin: string): boolean {
  return (
    /^http:\/\/localhost:\d+$/.test(origin) ||
    /\.videolab-studio\.pages\.dev$/.test(origin) ||
    origin === 'https://videolab-studio.pages.dev' ||
    /\.videolab\.video$/.test(origin) ||
    origin === 'https://app.videolab.app' ||
    origin === 'https://studio.videolab.app'
  );
}
