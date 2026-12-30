import React from "react";

// Shared SVG sprite icon helper (extracted to eliminate the app-core <-> app-map circular import).
export const Icon = ({ id, size = 18 }) =>
  React.createElement("svg", { width: size, height: size, "aria-hidden": true },
    React.createElement("use", { href: `assets/icons.svg#${id}` }));
