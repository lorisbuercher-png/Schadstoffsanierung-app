import type { MetadataRoute } from "next";

export const dynamic = "force-static";

/** Damit sich die App auf dem Handy wie eine echte App auf den Home-Bildschirm legen lässt */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "B&B Baustellenordner",
    short_name: "Baustellenordner",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    icons: [{ src: "/bb-mark.png", sizes: "1254x1254", type: "image/png" }],
  };
}
