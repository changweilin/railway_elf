// Bottom train schedule sheet, empty-state renderer, and train card component.
import React from "react";
import { Icon } from "./ui-icons.js";
import { formatClock, formatCountdown } from "./app-format.js";

// EMPTY-STATE RENDERER — single source of truth for "why is the train list
// blank right now". Four flavours, ranked by specificity:
//   1. no location yet               → ask user to pick one
//   2. off-rail (location set, but   → tell them how far the closest line is
//      no candidate line in range)
//   3. filters too tight             → suggest loosening direction / type
//   4. genuinely nothing within ±30m → show a quiet "no trains" message
export function renderEmptyState({ nearest, offRail, dirFilter, typeFilters }) {
  let iconId = 'me-clock';
  let title = '沒有符合的列車';
  let detail = null;
  if (!nearest && !offRail) {
    iconId = 'me-locate';
    title = '尚未選擇位置';
    detail = '可以使用上方搜尋、按定位按鈕,或在地圖上直接點選一個位置。';
  } else if (offRail) {
    iconId = 'me-locate';
    title = '目前位置不在任何鐵道附近';
    detail = `最近的「${offRail.lineName}」距離 ${offRail.dist.toFixed(1)} km,可以再放大地圖、或挑一個更靠近鐵道的位置。`;
  } else if (dirFilter !== 'all' || (typeFilters && typeFilters.length > 0)) {
    iconId = 'me-clock';
    title = '此篩選下沒有列車';
    detail = '可以放寬方向或車種篩選,或調整預測時間試試。';
  } else {
    detail = '附近 ±30 分鐘內目前沒有列車經過,可以試著調整預測時間。';
  }
  return React.createElement("div", { className: "train-empty" },
    React.createElement(Icon, { id: iconId, size: 32 }),
    React.createElement("div", { className: "train-empty-title" }, title),
    detail && React.createElement("div", { className: "train-empty-detail" }, detail),
  );
}

export function TrainSheet({
  collapsed, onToggle, nearest, offRail, candidates, activeLineId, setActiveLineId,
  trains, totalCount, liveTrainCount, dirFilter, setDirFilter, typeFilters, setTypeFilters,
  availableTypes, targetTime, onSelect,
}) {
  const toggleType = (t) => {
    setTypeFilters(typeFilters.includes(t)
      ? typeFilters.filter(x => x !== t)
      : [...typeFilters, t]);
  };
  // ===== Draggable resize on the handle =====
  const sheetRef = React.useRef(null);
  const dragRef = React.useRef({ active: false, startY: 0, startH: 0, moved: false });
  const SHEET_MIN = 120;
  // Persisted height in px
  const [userHeight, setUserHeight] = React.useState(() => {
    try {
      const v = localStorage.getItem('relf.sheetHeight');
      const n = v != null ? parseInt(v, 10) : NaN;
      return Number.isFinite(n) ? n : null;
    } catch { return null; }
  });
  React.useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    if (userHeight == null) {
      el.style.removeProperty('--sheet-user-height');
      el.removeAttribute('data-user-sized');
    } else {
      el.style.setProperty('--sheet-user-height', userHeight + 'px');
      el.setAttribute('data-user-sized', '');
    }
  }, [userHeight]);
  React.useEffect(() => {
    try {
      if (userHeight == null) localStorage.removeItem('relf.sheetHeight');
      else localStorage.setItem('relf.sheetHeight', String(userHeight));
    } catch {}
  }, [userHeight]);
  const beginDrag = (clientY) => {
    const el = sheetRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = { active: true, startY: clientY, startH: rect.height, moved: false };
    document.body.classList.add('sheet-resizing');
    el.classList.add('resizing');
    el.querySelector('.sheet-handle')?.classList.add('dragging');
  };
  React.useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current.active) return;
      const y = e.touches ? e.touches[0].clientY : e.clientY;
      const dy = dragRef.current.startY - y; // dragging UP increases height
      if (Math.abs(dy) > 4) dragRef.current.moved = true;
      // Map area = window.innerHeight - toolbarHeight; cap to 85%
      const map = document.querySelector('.map-wrap, .map-area, .leaflet-container')?.parentElement
        || document.querySelector('.main');
      const mapH = map ? map.getBoundingClientRect().height : window.innerHeight;
      const max = Math.floor(mapH * 0.85);
      let h = Math.round(dragRef.current.startH + dy);
      if (h < SHEET_MIN) h = SHEET_MIN;
      if (h > max) h = max;
      setUserHeight(h);
      if (e.cancelable) e.preventDefault();
    };
    const onUp = () => {
      if (!dragRef.current.active) return;
      const moved = dragRef.current.moved;
      dragRef.current.active = false;
      document.body.classList.remove('sheet-resizing');
      const el = sheetRef.current;
      if (el) el.classList.remove('resizing');
      el?.querySelector('.sheet-handle')?.classList.remove('dragging');
      // If user didn't actually drag, treat as click → toggle
      if (!moved) onToggle && onToggle();
      window.dispatchEvent(new Event('resize'));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    window.addEventListener('touchcancel', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
      window.removeEventListener('touchcancel', onUp);
    };
  }, [onToggle]);
  const onHandleMouseDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    beginDrag(e.clientY);
  };
  const onHandleTouchStart = (e) => {
    if (!e.touches || e.touches.length === 0) return;
    beginDrag(e.touches[0].clientY);
  };
  const onHandleDoubleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setUserHeight(null); // reset
    window.dispatchEvent(new Event('resize'));
  };
  return React.createElement("div", {
    ref: sheetRef,
    className: "sheet " + (collapsed ? "collapsed" : ""),
  },
    React.createElement("div", {
      className: "sheet-handle",
      onMouseDown: onHandleMouseDown,
      onTouchStart: onHandleTouchStart,
      onDoubleClick: onHandleDoubleClick,
      title: "拖曳調整高度・雙擊重設・單擊收合",
      role: "separator",
      "aria-orientation": "horizontal",
    }),
    React.createElement("div", { className: "sheet-head" },
      React.createElement("span", { className: "sheet-title" },
        React.createElement(Icon, { id: "me-clock", size: 16 }),
        "即將通過",
      ),
      React.createElement("span", { className: "sheet-count" }, trains.length, " 班"),
      React.createElement("span", { className: "sheet-sub" },
        typeof liveTrainCount === 'number' && React.createElement("span", { className: "sheet-live" },
          React.createElement("span", { className: "sheet-live-dot" }),
          liveTrainCount, " 列運行中",
        ),
        activeLineId === 'all' && candidates && candidates.length > 1
          ? `全部 ${candidates.length} 條線`
          : (nearest ? nearest.line.name : (offRail ? "不在鐵道附近" : "—"))),
    ),
    !collapsed && React.createElement(React.Fragment, null,
      candidates && candidates.length > 1 && React.createElement("div", {
        className: "sheet-filters",
        style: { borderBottom: '1px dashed var(--me-border)' },
      },
        React.createElement("span", {
          style: { fontSize: 11, color: 'var(--me-text-muted)', alignSelf: 'center', marginRight: 4 },
        }, "在這附近："),
        React.createElement("button", {
          key: '__all__',
          type: "button",
          className: "pill " + (activeLineId === 'all' ? 'active' : ''),
          onClick: () => setActiveLineId && setActiveLineId('all'),
          title: `全部 ${candidates.length} 條線`,
        },
          React.createElement("span", {
            className: "pill-dot",
            style: {
              background: `linear-gradient(135deg, ${candidates.slice(0, 3).map(c => c.line.color).join(', ')})`,
            },
          }),
          "全部",
          React.createElement("span", {
            style: { fontSize: 10, opacity: 0.65, marginLeft: 4 },
          }, candidates.length, " 條"),
        ),
        candidates.map(c =>
          React.createElement("button", {
            key: c.line.id,
            type: "button",
            className: "pill " + (c.line.id === activeLineId ? 'active' : ''),
            onClick: () => setActiveLineId && setActiveLineId(c.line.id),
            title: `${c.line.name} · ${c.dist.toFixed(2)} km`,
          },
            React.createElement("span", {
              className: "pill-dot",
              style: { background: c.line.color },
            }),
            c.line.name,
            React.createElement("span", {
              style: { fontSize: 10, opacity: 0.65, marginLeft: 4 },
            }, c.dist.toFixed(1), " km"),
          )
        ),
      ),
      React.createElement("div", { className: "sheet-filters" },
        React.createElement("button", {
          type: "button",
          className: "pill " + (dirFilter === 'all' ? 'active' : ''),
          onClick: () => setDirFilter('all'),
        }, "全部方向"),
        React.createElement("button", {
          type: "button",
          className: "pill " + (dirFilter === 'up' ? 'active' : ''),
          onClick: () => setDirFilter('up'),
        }, React.createElement("span", { className: "pill-dot", style: { background: 'var(--me-info)' } }),
          (activeLineId !== 'all' && nearest && nearest.line && nearest.line.directions && nearest.line.directions.up) || "上行"),
        React.createElement("button", {
          type: "button",
          className: "pill " + (dirFilter === 'down' ? 'active' : ''),
          onClick: () => setDirFilter('down'),
        }, React.createElement("span", { className: "pill-dot", style: { background: 'var(--me-warning)' } }),
          (activeLineId !== 'all' && nearest && nearest.line && nearest.line.directions && nearest.line.directions.down) || "下行"),
        React.createElement("span", { style: {
          width: 1, alignSelf: 'stretch', background: 'var(--me-border)', margin: '0 4px', flexShrink: 0,
        } }),
        availableTypes.map(t =>
          React.createElement("button", {
            key: t,
            type: "button",
            className: "pill " + (typeFilters.includes(t) ? 'active' : ''),
            onClick: () => toggleType(t),
          }, t)
        ),
      ),
      React.createElement("div", { className: "train-list" },
        trains.length === 0
          ? renderEmptyState({ nearest, offRail, dirFilter, typeFilters })
          : trains.slice(0, 40).map(t =>
              React.createElement(TrainCard, {
                key: t.id, train: t, targetTime, onSelect: () => onSelect(t),
                showLine: activeLineId === 'all',
              }))
      ),
    ),
  );
}

export function TrainCard({ train, targetTime, onSelect, showLine }) {
  const diffMs = train.passTime - targetTime;
  const cd = formatCountdown(diffMs);
  const firstStop = train.stops[0].name;
  const lastStop = train.stops[train.stops.length - 1].name;
  const passing = Math.abs(diffMs) < 3 * 60 * 1000;
  const prev = train.prevStop, next = train.nextStop;

  return React.createElement("div", {
    className: "train-card " + (passing ? "passing" : ""),
    role: "button",
    tabIndex: 0,
    onClick: onSelect,
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect && onSelect();
      }
    },
  },
    React.createElement("div", { className: "tc-countdown" },
      React.createElement("div", { className: "tc-countdown-value " + cd.cls }, cd.text),
      React.createElement("div", { className: "tc-countdown-unit" }, cd.unit),
    ),
    React.createElement("div", { className: "tc-main" },
      React.createElement("div", { className: "tc-head" },
        React.createElement("span", {
          className: "tc-badge",
          style: {
            background: train.badgeColor + '22',
            color: train.badgeColor,
            border: `1px solid ${train.badgeColor}44`,
          },
        }, train.badge),
        React.createElement("span", { className: "tc-number" }, train.number, " 次"),
        showLine && train.line && React.createElement("span", {
          className: "tc-line-tag",
          style: {
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '2px 6px',
            fontSize: 10, fontWeight: 500,
            color: train.line.color,
            background: train.line.color + '14',
            border: `1px solid ${train.line.color}33`,
            borderRadius: 4,
            whiteSpace: 'nowrap',
          },
        },
          React.createElement("span", {
            style: { width: 6, height: 6, borderRadius: '50%', background: train.line.color },
          }),
          train.line.name,
        ),
        React.createElement("span", {
          className: "tc-route-mini",
          title: `${firstStop} → ${lastStop}`,
        }, firstStop, " → ", lastStop),
      ),
      prev && next && React.createElement("div", { className: "tc-segment" },
        React.createElement("span", { className: "tc-seg-stop" },
          React.createElement("span", { className: "tc-seg-time" }, formatClock(prev.departure)),
          React.createElement("span", { className: "tc-seg-name", title: prev.name },
            React.createElement("span", { className: "tc-seg-name-inner" }, prev.name)),
        ),
        React.createElement("span", { className: "tc-seg-arrow" }, "──▶"),
        React.createElement("span", { className: "tc-seg-stop tc-seg-stop-end" },
          React.createElement("span", { className: "tc-seg-time" }, formatClock(next.arrival)),
          React.createElement("span", { className: "tc-seg-name", title: next.name },
            React.createElement("span", { className: "tc-seg-name-inner" }, next.name)),
        ),
      ),
    ),
    React.createElement("div", { className: "tc-right" },
      React.createElement("div", { className: "tc-time" }, formatClock(train.passTime)),
      React.createElement("div", {
        className: "tc-dir " + (train.direction === 'up' ? 'northbound' : 'southbound'),
        title: train.directionLabel || (train.direction === 'up' ? '上行' : '下行'),
      },
        (train.direction === 'up' ? '▲ ' : '▼ ') + (train.directionLabel || (train.direction === 'up' ? '上行' : '下行')),
      ),
    ),
  );
}
