import React, { useEffect, useState } from "react";
import { Icon } from "./ui-icons.js";

function AboutFavicon({ host, label }) {
  const sources = [
    `https://www.google.com/s2/favicons?domain=${host}&sz=64`,
    `https://icons.duckduckgo.com/ip3/${host}.ico`,
  ];
  const [idx, setIdx] = useState(0);
  const [failed, setFailed] = useState(false);
  if (failed) {
    return React.createElement("span", {
      className: "about-favicon about-favicon-fallback",
      "aria-hidden": "true",
    }, (label || host).charAt(0).toUpperCase());
  }
  return React.createElement("img", {
    className: "about-favicon",
    src: sources[idx],
    alt: "",
    width: 16, height: 16, loading: "lazy",
    onError: () => {
      if (idx < sources.length - 1) setIdx(idx + 1);
      else setFailed(true);
    },
  });
}

export function HelpModal({ onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose && onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tips = [
    ["地圖選點", "點擊地圖任一位置或使用上方搜尋，立即吸附最近鐵道（2 km 內）並預估 ±30 分鐘經過列車。"],
    ["時間預覽", "右上角時鐘可快速切換「現在／預測」，點擊時鐘展開時間滑桿與自訂日期時間。"],
    ["篩選與路線", "底部面板可切換候選路線、方向與車種；拖曳上方把柄可調整高度，雙擊重設。"],
    ["立體化圖層", "左側面板可切換鐵道類型與「顯示立體化差異」（平面／地下化／隧道／高架）。"],
  ];

  const links = [
    { href: "https://github.com/changweilin", label: "GitHub", host: "github.com" },
    { href: "https://www.linkedin.com/in/wei-lin-chang-ba38049a/", label: "LinkedIn", host: "linkedin.com" },
    { href: "https://changweilin.github.io/demo_link/", label: "Portfolio", host: "changweilin.github.io" },
  ];

  return React.createElement("div", {
    className: "fav-modal-backdrop",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "使用說明與關於",
    onClick: onClose,
  },
    React.createElement("div", {
      className: "fav-modal help-modal",
      onClick: (e) => e.stopPropagation(),
    },
      React.createElement("div", { className: "fav-modal-header" },
        React.createElement("div", { className: "fav-modal-title" }, "Railway Elf · 使用說明"),
        React.createElement("button", {
          type: "button",
          className: "fav-modal-close",
          onClick: onClose,
          "aria-label": "關閉",
        }, React.createElement(Icon, { id: "me-close", size: 16 })),
      ),
      React.createElement("div", { className: "fav-modal-body" },
        React.createElement("div", { className: "help-list" },
          tips.map(([title, desc]) =>
            React.createElement("div", { key: title, className: "help-item" },
              React.createElement("div", null,
                React.createElement("strong", null, title, "："),
                desc,
              ),
            )
          ),
        ),
        React.createElement("div", { className: "help-shortcuts" },
          [['/', '搜尋地點'], ['T', '切換主題'], ['?', '開啟說明'], ['Esc', '關閉視窗']].map(([k, label]) =>
            React.createElement("span", { key: k, className: "help-shortcut-chip" },
              React.createElement("kbd", { className: "help-kbd" }, k),
              label,
            )
          ),
        ),
        React.createElement("div", { className: "help-divider" }),
        React.createElement("div", { className: "about-me" },
          React.createElement("div", { className: "about-name" }, "Chang Wei Lin"),
          React.createElement("blockquote", { className: "about-quote" },
            React.createElement("div", { className: "about-quote-zh" }, "我愛星空至深，無懼黑夜。"),
            React.createElement("div", { className: "about-quote-en" },
              "We have loved the stars too fondly to fear the dark."),
            React.createElement("cite", { className: "about-quote-cite" },
              "— ",
              React.createElement("span", { className: "about-quote-work" }, "The Old Astronomer"),
              ", Sarah Williams"),
          ),
          React.createElement("div", { className: "about-links" },
            links.map((l) =>
              React.createElement("a", {
                key: l.href,
                className: "about-link",
                href: l.href,
                target: "_blank",
                rel: "noopener noreferrer",
                title: l.href,
              },
                React.createElement(AboutFavicon, { host: l.host, label: l.label }),
                React.createElement("span", null, l.label),
              )
            ),
          ),
        ),
      ),
      React.createElement("div", { className: "fav-modal-footer" },
        React.createElement("button", { type: "button", className: "btn-soft", onClick: onClose }, "關閉"),
      ),
    ),
  );
}
