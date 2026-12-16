import React from 'react';
import { DAY_OPTIONS, getGCalColor, timeToMinutes } from '../core/presets.js';

const START_HOUR = 6;
const END_HOUR = 22;
const PX_PER_MINUTE = 0.96;

function formatShortDM(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
  const [, m, d] = ymd.split('-');
  return `${d}/${m}`;
}

/**
 * Assign side-by-side lanes when two courses share overlapping hours on the same weekday
 * (common at HCMUS for half-semester / staggered-start courses).
 */
function layoutDayLanes(dayCourses) {
  const items = dayCourses.map((course) => ({
    course,
    startMin: Math.max(START_HOUR * 60, timeToMinutes(course.timeRange.startTime)),
    endMin: Math.min(END_HOUR * 60, timeToMinutes(course.timeRange.endTime)),
    lane: 0,
    laneCount: 1,
  }));

  // Group into connected overlap clusters
  let cluster = [];
  let clusterMaxEnd = -1;

  const finalizeCluster = (grp) => {
    if (grp.length <= 1) return;
    const laneEnds = [];
    grp.forEach((item) => {
      let placed = -1;
      for (let l = 0; l < laneEnds.length; l += 1) {
        if (laneEnds[l] <= item.startMin) {
          placed = l;
          laneEnds[l] = item.endMin;
          break;
        }
      }
      if (placed === -1) {
        placed = laneEnds.length;
        laneEnds.push(item.endMin);
      }
      item.lane = placed;
    });
    grp.forEach((item) => {
      item.laneCount = laneEnds.length;
    });
  };

  for (const item of items) {
    if (cluster.length === 0 || item.startMin < clusterMaxEnd) {
      cluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.endMin);
    } else {
      finalizeCluster(cluster);
      cluster = [item];
      clusterMaxEnd = item.endMin;
    }
  }
  finalizeCluster(cluster);

  return items;
}

export default function TimetableGrid({ courses, semesterStartDate, onSelectCourse }) {
  const activeCourses = courses.filter((c) => c.enabled !== false);
  const totalHeight = (END_HOUR - START_HOUR) * 60 * PX_PER_MINUTE;
  const hours = [];
  for (let h = START_HOUR; h <= END_HOUR; h += 1) {
    hours.push(h);
  }

  return (
    <div className="timetable-scroll">
      <div className="timetable-grid" role="region" aria-label="Thời khóa biểu tuần">
        <div className="tt-corner">Giờ</div>
        {DAY_OPTIONS.map((d) => (
          <div key={d.value} className="tt-day-head">
            {d.label}
          </div>
        ))}

        {/* Left Hour Axis */}
        <div className="tt-time-axis" style={{ height: `${totalHeight}px` }}>
          {hours.slice(0, -1).map((h) => {
            const top = (h - START_HOUR) * 60 * PX_PER_MINUTE;
            return (
              <div key={h} className="tt-hour-label" style={{ top: `${top + 10}px` }}>
                {String(h).padStart(2, '0')}:00
              </div>
            );
          })}
        </div>

        {/* 7 Day Columns */}
        {DAY_OPTIONS.map((day) => {
          const dayCourses = activeCourses
            .filter((c) => Number(c.dayOfWeek) === day.value)
            .sort((a, b) => timeToMinutes(a.timeRange.startTime) - timeToMinutes(b.timeRange.startTime));

          const laidOut = layoutDayLanes(dayCourses);

          return (
            <div key={day.value} className="tt-day-col" style={{ height: `${totalHeight}px` }}>
              {hours.slice(0, -1).map((h) => (
                <div
                  key={h}
                  className="tt-hour-line"
                  style={{ top: `${(h - START_HOUR) * 60 * PX_PER_MINUTE}px` }}
                />
              ))}

              {laidOut.map(({ course, startMin, endMin, lane, laneCount }, idx) => {
                const top = (startMin - START_HOUR * 60) * PX_PER_MINUTE;
                const height = Math.max(54, (endMin - startMin) * PX_PER_MINUTE - 2);
                const isCompact = height < 96;
                const color = getGCalColor(course.colorId);

                const widthPct = 100 / laneCount;
                const leftPct = lane * widthPct;
                const hasCustomStart =
                  course.startDateOverride && course.startDateOverride !== semesterStartDate;
                const shortStart = hasCustomStart ? formatShortDM(course.startDateOverride) : '';
                const showSecondMetaLine = Boolean(shortStart) && height >= 104;

                return (
                  <button
                    key={course.id}
                    type="button"
                    className="tt-event"
                    onClick={() => onSelectCourse(course)}
                    style={{
                      top: `${top + 1}px`,
                      height: `${height}px`,
                      left: `calc(${leftPct}% + 3px)`,
                      right: 'auto',
                      width: `calc(${widthPct}% - 6px)`,
                      backgroundColor: color.softBg,
                      borderLeftColor: color.hex,
                      color: color.text,
                      zIndex: idx + 1,
                    }}
                    title={`${course.name} • ${course.timeRange.periodLabel} (${course.timeRange.startTime}–${course.timeRange.endTime}) • ${course.firstDate || ''} → ${course.lastDate || ''}`}
                  >
                    <span className="tt-event-time">
                      {course.timeRange.startTime}–{course.timeRange.endTime} · {course.timeRange.periodLabel}
                    </span>
                    <span
                      className="tt-event-title"
                      style={isCompact ? { WebkitLineClamp: 1 } : undefined}
                    >
                      {course.code ? `${course.code} — ` : ''}
                      {course.name}
                    </span>
                    <span className="tt-event-meta">
                      {course.credits} TC{course.room ? ` · ${course.room}` : ''} · {course.weeksLabel}
                      {!showSecondMetaLine && shortStart ? ` · BĐ ${shortStart}` : ''}
                    </span>
                    {showSecondMetaLine && (
                      <span className="tt-event-meta mono" style={{ fontWeight: 600 }}>
                        Bắt đầu: {course.startDateOverride}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
