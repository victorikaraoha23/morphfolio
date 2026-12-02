import { ImageResponse } from "next/og";

import { PortfolioSocialImage } from "@/components/portfolio-social-image";

export const alt = "Victor Ikaraoha — Software Developer and Independent Product Builder";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(<PortfolioSocialImage />, size);
}
