// The browser stays on the Pages origin; API traffic uses the same-account service binding.
export default {
  fetch(request, env) {
    if (new URL(request.url).pathname.startsWith('/api/')) {
      return env.ORDER_API.fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};
