import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The fee calculator page is read from disk at request time, so tell the
  // build to ship it with that route.
  outputFileTracingIncludes: {
    '/tools/fee-calculator/embed': ['./lib/tools/fee-calculator.html'],
  },
};

export default nextConfig;
