import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AgriFarm — बालीमा समस्या? फोटो पठाउनुहोस्",
    short_name: "AgriFarm",
    description:
      "बाली वा पशुपन्छीको फोटो पठाएर तुरुन्त AI सल्लाह पाउनुहोस्, वा प्रमाणित कृषि प्रविधिज्ञसँग परामर्श गर्नुहोस्।",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#edf5ea",
    theme_color: "#1b5e38",
    lang: "ne",
    categories: ["agriculture", "productivity", "utilities"],
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
