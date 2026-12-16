import React from 'react';
import { DAY_OPTIONS, getGCalColor, timeToMinutes } from '../core/presets.js';

const START_HOUR = 6;
const END_HOUR = 22;
const PX_PER_MINUTE = 0.96; // ~57.6px per hour -> crisp breathing room even for 2-period blocks

export default function TimetableGrid({ courses, onSelectCourse }) {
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

          return (
            <div key={day.value} className="tt-day-col" style={{ height: `${totalHeight}px` }}>
              {hours.slice(0, -1).map((h) => (
                <div
                  key={h}
                  className="tt-hour-line"
                  style={{ top: `${(h - START_HOUR) * 60 * PX_PER_MINUTE}px` }}
                />
              ))}

              {dayCourses.map((course, idx) => {
                const startMin = Math.max(START_HOUR * 60, timeToMinutes(course.timeRange.startTime));
                const endMin = Math.min(END_HOUR * 60, timeToMinutes(course.timeRange.endTime));
                const top = (startMin - START_HOUR * 60) * PX_PER_MINUTE;
                const height = Math.max(54, (endMin - startMin) * PX_PER_MINUTE - 2);
                const isCompact = height < 96;
                const color = getGCalColor(course.colorId);

                return (
                  <button
                    key={course.id}
                    type="button"
                    className="tt-event"
                    onClick={() => onSelectCourse(course)}
                    style={{
                      top: `${top + 1}px`,
                      height: `${height}px`,
                      backgroundColor: color.softBg,
                      borderLeftColor: color.hex,
                      color: color.text,
                      zIndex: idx + 1,
                    }}
                    title={`${course.name} • ${course.timeRange.periodLabel} (${course.timeRange.startTime}–${course.timeRange.endTime}) • ${course.weeksLabel}`}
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
                    </span>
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
