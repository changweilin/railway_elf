// Train detail modal — route summary, stats, snap distance banner, and full stop timetable.
import React from "react";
import { Icon } from "./ui-icons.js";
import { formatClock, formatCountdown } from "./app-format.js";

export function TrainModal({ train, nearest, targetTime, onClose, onFlyToTrain }) {
  // Trains can arrive here from two sources:
  //   • the bottom sheet — they carry passTime/prevStop/nextStop computed at
  //     the user's snap point;
  //   • a marker click on the map — they carry livePos/liveKm/phase but no
  //     snap-point fields.
  // Treat all snap-point-specific data as optional so a map click never
  // throws (formatClock(undefined) used to crash the whole tree).
  const hasPassTime = train.passTime instanceof Date && !isNaN(train.passTime);
  const diffMs = hasPassTime ? (train.passTime - targetTime) : null;
  const cd = hasPassTime ? formatCountdown(diffMs) : null;
  const firstStop = train.stops[0];
  const lastStop = train.stops[train.stops.length - 1];
  const totalKm = Math.abs(lastStop.km - firstStop.km);
  const duration = (train.endTime - train.startTime) / 60000;
  const stopsCount = train.stops.length;
  const phaseLabel = train.phase === 'dwelling' ? '停靠中'
    : train.phase === 'running' ? '運行中'
    : null;

  // Find the upcoming stop relative to targetTime — used to highlight the
  // train's progress along the timetable when no snap point is available.
  let upcomingIdx = -1;
  for (let i = 0; i < train.stops.length; i++) {
    if (train.stops[i].arrival >= targetTime) { upcomingIdx = i; break; }
  }

  return React.createElement("div", {
    className: "modal-backdrop",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": `${train.badge} ${train.number} 次列車詳情`,
    onClick: onClose,
  },
    React.createElement("div", { className: "modal", onClick: (e) => e.stopPropagation() },
      React.createElement("div", { className: "modal-head" },
        React.createElement("span", {
          className: "tc-badge",
          style: {
            background: train.badgeColor + '22',
            color: train.badgeColor,
            border: `1px solid ${train.badgeColor}44`,
            padding: '4px 10px', fontSize: 11,
          },
        }, train.badge),
        React.createElement("div", { style: { flex: 1, minWidth: 0 } },
          React.createElement("div", {
            style: { fontFamily: 'var(--me-font-mono)', fontSize: 18, fontWeight: 700 },
          }, train.number, " 次"),
          React.createElement("div", {
            style: { fontSize: 12, color: 'var(--me-text-secondary)' },
          }, train.directionLabel || (train.direction === 'up' ? '上行' : '下行')),
        ),
        phaseLabel && React.createElement("span", {
          style: {
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 10px',
            fontSize: 11, fontWeight: 600,
            borderRadius: 999,
            background: train.phase === 'dwelling' ? 'rgba(251,191,36,0.15)' : 'rgba(34,197,94,0.15)',
            color: train.phase === 'dwelling' ? 'var(--me-warning)' : '#22c55e',
            border: `1px solid ${train.phase === 'dwelling' ? 'rgba(251,191,36,0.35)' : 'rgba(34,197,94,0.35)'}`,
          },
        },
          React.createElement("span", {
            style: {
              width: 6, height: 6, borderRadius: '50%',
              background: 'currentColor',
              animation: train.phase === 'running' ? 'pulse 1.5s ease-in-out infinite' : 'none',
            },
          }),
          phaseLabel,
        ),
        onFlyToTrain && React.createElement("button", {
          type: "button",
          className: "modal-action",
          onClick: () => onFlyToTrain(train),
          title: "在地圖上顯示列車位置",
        },
          React.createElement(Icon, { id: "me-locate", size: 14 }),
          React.createElement("span", null, "顯示位置"),
        ),
        React.createElement("button", { type: "button", className: "modal-close", "aria-label": "關閉", onClick: onClose },
          React.createElement(Icon, { id: "me-close", size: 18 })),
      ),
      React.createElement("div", { className: "modal-body" },
        React.createElement("div", {
          style: {
            display: 'grid',
            gridTemplateColumns: '1fr auto 1fr',
            gap: 12, alignItems: 'center',
            padding: '12px',
            background: 'var(--me-bg-tertiary)',
            border: '1px solid var(--me-border)',
            borderRadius: 'var(--me-radius-sm)',
            marginBottom: 12,
          },
        },
          React.createElement("div", { style: { textAlign: 'left', minWidth: 0 } },
            React.createElement("div", {
              style: { fontSize: 10, color: 'var(--me-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' },
            }, "起站"),
            React.createElement("div", {
              style: { fontSize: 14, fontWeight: 600, color: 'var(--me-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
            }, firstStop.name),
            React.createElement("div", {
              style: { fontFamily: 'var(--me-font-mono)', fontSize: 12, color: 'var(--me-text-secondary)' },
            }, formatClock(firstStop.departure)),
          ),
          React.createElement("div", {
            style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, color: 'var(--me-text-muted)', fontSize: 11 },
          },
            React.createElement("span", null, train.line.name),
            React.createElement("span", { style: { fontSize: 14 } }, "──▶"),
          ),
          React.createElement("div", { style: { textAlign: 'right', minWidth: 0 } },
            React.createElement("div", {
              style: { fontSize: 10, color: 'var(--me-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' },
            }, "迄站"),
            React.createElement("div", {
              style: { fontSize: 14, fontWeight: 600, color: 'var(--me-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
            }, lastStop.name),
            React.createElement("div", {
              style: { fontFamily: 'var(--me-font-mono)', fontSize: 12, color: 'var(--me-text-secondary)' },
            }, formatClock(lastStop.arrival)),
          ),
        ),
        React.createElement("div", { className: "modal-stats" },
          hasPassTime
            ? React.createElement("div", { className: "modal-stat" },
                React.createElement("div", { className: "modal-stat-label" }, "通過時間"),
                React.createElement("div", { className: "modal-stat-value" }, formatClock(train.passTime)))
            : React.createElement("div", { className: "modal-stat" },
                React.createElement("div", { className: "modal-stat-label" }, "出發"),
                React.createElement("div", { className: "modal-stat-value" }, formatClock(firstStop.departure))),
          hasPassTime
            ? React.createElement("div", { className: "modal-stat" },
                React.createElement("div", { className: "modal-stat-label" }, "倒數"),
                React.createElement("div", {
                  className: "modal-stat-value",
                  style: diffMs >= 0 && diffMs < 5 * 60000 ? {
                    background: 'var(--me-accent-gradient)',
                    WebkitBackgroundClip: 'text', backgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  } : {},
                }, cd.text + (cd.unit.includes('分') ? ' 分' : cd.unit === '即將通過' ? '' : ' ' + cd.unit)),
              )
            : React.createElement("div", { className: "modal-stat" },
                React.createElement("div", { className: "modal-stat-label" }, "終點"),
                React.createElement("div", { className: "modal-stat-value" }, formatClock(lastStop.arrival))),
          React.createElement("div", { className: "modal-stat" },
            React.createElement("div", { className: "modal-stat-label" }, "全程"),
            React.createElement("div", { className: "modal-stat-value" }, Math.round(duration) + ' 分')),
          React.createElement("div", { className: "modal-stat" },
            React.createElement("div", { className: "modal-stat-label" }, "里程"),
            React.createElement("div", { className: "modal-stat-value" }, totalKm.toFixed(1) + ' km')),
          React.createElement("div", { className: "modal-stat" },
            React.createElement("div", { className: "modal-stat-label" }, "停靠"),
            React.createElement("div", { className: "modal-stat-value" }, stopsCount + ' 站')),
          React.createElement("div", { className: "modal-stat" },
            React.createElement("div", { className: "modal-stat-label" }, "車種"),
            React.createElement("div", { className: "modal-stat-value", style: { fontSize: 14 } }, train.type)),
        ),
        (train.snap || nearest) && hasPassTime && React.createElement("div", {
          style: {
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 10px', marginBottom: 12,
            background: 'rgba(251,191,36,0.08)',
            border: '1px solid rgba(251,191,36,0.25)',
            borderRadius: 'var(--me-radius-sm)',
            fontSize: 12, color: 'var(--me-text-secondary)',
          },
        },
          React.createElement(Icon, { id: "me-locate", size: 14 }),
          (() => {
            const ref = train.snap || nearest;
            return React.createElement("span", null,
              "於距您 ",
              React.createElement("strong", { style: { color: 'var(--me-warning)' } }, ref.dist.toFixed(2), " km"),
              " 的軌道上經過 (里程 ", ref.km.toFixed(1), " km)",
            );
          })(),
        ),
        React.createElement("div", {
          style: { fontSize: 12, color: 'var(--me-text-muted)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.05em' },
        }, "停靠站"),
        React.createElement("div", { className: "timetable" },
          train.stops.map((s, i) => {
            const past = s.arrival < targetTime;
            const isUpcoming = i === upcomingIdx;
            const hl = nearest && train.prevStop && train.prevStop.stationIdx === s.stationIdx;
            const dwellMin = s.dwellSec ? Math.round(s.dwellSec / 60) : 0;
            return React.createElement("div", {
              key: i,
              className: "tt-stop " + (past ? "past " : "") + (hl || (isUpcoming && !hasPassTime) ? "highlight" : ""),
            },
              React.createElement("span", { className: "tt-name" },
                s.name,
                dwellMin > 0 && React.createElement("span", {
                  style: { fontSize: 10, color: 'var(--me-text-muted)', marginLeft: 6, fontWeight: 400 },
                }, "停 ", dwellMin, " 分"),
              ),
              React.createElement("span", { className: "tt-dist" }, s.km.toFixed(1) + ' km'),
              React.createElement("span", { className: "tt-time" }, formatClock(s.arrival)),
            );
          }),
        ),
      ),
    ),
  );
}
