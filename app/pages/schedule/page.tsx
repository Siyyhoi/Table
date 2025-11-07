"use client";

import React, { useState, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { motion } from 'framer-motion';
import Swal from "sweetalert2";
interface Subject {
  id: string;
  code: string;
  name: string;
  teacher: string;
  color?: string;
}

interface TimeSlot {
  day: string;
  time: string;
  subjectId?: string;
  rowSpan?: number;
  colSpan?: number;
  // true when this slot is part of a merged group but not the root cell
  merged?: boolean;
}

export default function Schedule() {
  const CANONICAL_DAYS = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"];
  // Schedule Settings State
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("16:00");
  const [selectedDays, setSelectedDays] = useState([
    "จันทร์",
    "อังคาร",
    "พุธ",
    "พฤหัสบดี",
    "ศุกร์"
  ]);

  // Subjects State
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [newSubject, setNewSubject] = useState<Subject>({
    id: "",
    code: "",
    name: "",
    teacher: "",
  });

  // Generate time slots (1 hour per slot)
  const generateTimeSlots = () => {
    const slots: TimeSlot[] = [];
    const start = parseInt(startTime.split(":")[0]);
    const end = parseInt(endTime.split(":")[0]);

    selectedDays.forEach(day => {
      for (let hour = start; hour < end; hour++) {
        slots.push({
          day,
          time: `${hour.toString().padStart(2, "0")}:00`,
        });
      }
    });

    // Sort slots by time first, then by day
    return slots.sort((a, b) => {
      if (a.time === b.time) {
        return selectedDays.indexOf(a.day) - selectedDays.indexOf(b.day);
      }
      return parseInt(a.time) - parseInt(b.time);
    });
  };

  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>(generateTimeSlots());

  // keep timeSlots in sync when start/end time or selectedDays change
  useEffect(() => {
    // generate base slots and preserve existing subject assignments where possible
    const base = generateTimeSlots();
    const newSlots = base.map((s) => {
      const existing = timeSlots.find((ts) => ts.day === s.day && ts.time === s.time);
      return { ...s, subjectId: existing?.subjectId };
    });
    // recalc merges and set
    recalcMerges(newSlots);
    setTimeSlots(newSlots);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startTime, endTime, selectedDays]);

  // Handle Subject Creation
  const handleAddSubject = () => {
    if (newSubject.name && newSubject.code && newSubject.teacher) {
      setSubjects([...subjects, {
        ...newSubject,
        id: Math.random().toString(36).substr(2, 9),
        color: `hsl(${Math.random() * 360}, 70%, 80%)`
      }]);
      setNewSubject({ id: "", code: "", name: "", teacher: "" });
    }
  };

  // Recalculate merges for all days based on subjectId runs
  const recalcMerges = (slots: TimeSlot[]) => {
    const times = Array.from(new Set(slots.map((s) => s.time))).sort();
    selectedDays.forEach((day) => {
      // reset merge state for this day
      times.forEach((t) => {
        const s = slots.find((x) => x.day === day && x.time === t);
        if (s) {
          s.merged = false;
          s.colSpan = undefined;
        }
      });

      let i = 0;
      while (i < times.length) {
        const t = times[i];
        const slot = slots.find((s) => s.day === day && s.time === t);
        if (!slot || !slot.subjectId) {
          i++;
          continue;
        }

        const subj = slot.subjectId;
        let run = 1;
        while (i + run < times.length) {
          const nt = times[i + run];
          const ns = slots.find((s) => s.day === day && s.time === nt);
          if (!ns || ns.subjectId !== subj) break;
          run++;
        }

        if (run > 1) {
          // root cell
          const root = slots.find((s) => s.day === day && s.time === times[i]);
          if (root) {
            root.colSpan = run;
            root.merged = false;
            root.subjectId = subj;
          }
          // mark others as merged (keep subjectId so we can expand later)
          for (let k = 1; k < run; k++) {
            const m = slots.find((s) => s.day === day && s.time === times[i + k]);
            if (m) {
              m.merged = true;
              m.colSpan = undefined;
              m.subjectId = subj;
            }
          }
        } else {
          const r = slots.find((s) => s.day === day && s.time === times[i]);
          if (r) {
            r.colSpan = undefined;
            r.merged = false;
          }
        }

        i += run;
      }
    });
  };

  // AI schedule generator (inside component so it can access state)
  const generateAISchedule = async () => {
    try {
      Swal.fire({
        title: "🤖 กำลังให้ AI จัดตาราง...",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading(),
      });

      const res = await fetch("/api/generate-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjects, days: selectedDays, start: startTime, end: endTime }),
      });

      const data = await res.json();
      Swal.close();

      if (data.error) {
        Swal.fire("เกิดข้อผิดพลาด", data.error, "error");
        return;
      }

      const newSlots = timeSlots.map((s) => ({ ...s }));
      for (const [dayKey, list] of Object.entries(data)) {
        const day = dayKey as string;
        (list as string[]).forEach((subjectName: string, i: number) => {
          const time = `${(parseInt(startTime.split(":")[0]) + i).toString().padStart(2, "0")}:00`;
          const slot = newSlots.find((s) => s.day === day && s.time === time);
          const subject = subjects.find((s) => s.name === subjectName);
          if (slot && subject) slot.subjectId = subject.id;
        });
      }

      // ensure merges are calculated
      recalcMerges(newSlots);
      setTimeSlots(newSlots);
      Swal.fire("สำเร็จ!", "AI จัดตารางให้เรียบร้อย 🎉", "success");
    } catch (err: any) {
      Swal.close();
      Swal.fire("เกิดข้อผิดพลาด", err?.message || String(err), "error");
    }
  };

  // Handle Drag End
  // Handle removing subject from a slot
  const handleRemoveSubject = (day: string, time: string) => {
    // Remove the whole contiguous group that contains this slot
    const newTimeSlots = timeSlots.map((s) => ({ ...s }));
    const times = Array.from(new Set(newTimeSlots.map((s) => s.time))).sort();
    const idx = times.indexOf(time);
    if (idx === -1) return;

    const target = newTimeSlots.find((s) => s.day === day && s.time === time);
    if (!target || !target.subjectId) return;
    const subj = target.subjectId;

    // expand backwards
    let start = idx;
    while (start > 0) {
      const prev = newTimeSlots.find((s) => s.day === day && s.time === times[start - 1]);
      if (!prev || prev.subjectId !== subj) break;
      start--;
    }

    // expand forwards
    let end = idx;
    while (end < times.length - 1) {
      const next = newTimeSlots.find((s) => s.day === day && s.time === times[end + 1]);
      if (!next || next.subjectId !== subj) break;
      end++;
    }

    for (let i = start; i <= end; i++) {
      const s = newTimeSlots.find((x) => x.day === day && x.time === times[i]);
      if (s) {
        s.subjectId = undefined;
        s.merged = false;
        s.colSpan = undefined;
      }
    }

    // Recalculate merges to clean up
    recalcMerges(newTimeSlots);
    setTimeSlots(newTimeSlots);
  };

  const handleDragEnd = (result: any) => {
    if (!result.destination) return;

    const { source, destination } = result;
    
    // If dragging from subject list to a time slot
    if (source.droppableId === "subjects" && destination.droppableId.includes("-")) {
      const subject = subjects.find((s) => s.id === result.draggableId);
      if (!subject) return;

      const [targetDay, targetTime] = destination.droppableId.split("-");

      // Create new array of time slots (copy)
      const newTimeSlots = timeSlots.map((s) => ({ ...s }));

      const target = newTimeSlots.find((s) => s.day === targetDay && s.time === targetTime);
      if (!target) return;

      // If same subject already in that slot -> remove the group
      if (target.subjectId === subject.id) {
        handleRemoveSubject(targetDay, targetTime);
        return;
      }

      // Place subject in target
      target.subjectId = subject.id;
      target.merged = false;
      target.colSpan = undefined;

      // Recalculate merges for the whole timetable
      recalcMerges(newTimeSlots);
      setTimeSlots(newTimeSlots);
    }
  };

  return (
    <div className="min-h-screen pl-20 p-8 bg-white">
      {/* Schedule Settings */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 p-6 bg-white rounded-xl shadow-lg"
      >
        <h2 className="text-2xl font-semibold mb-4 text-gray-900">ตั้งค่าเวลาเรียน</h2>
        <div className="flex gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-900">เวลาเริ่ม</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="border border-blue-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow text-gray-900"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-900">เวลาสิ้นสุด</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="border border-blue-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow text-gray-900"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium mb-2 text-gray-900">วันเรียน</label>
          <div className="flex gap-2 flex-wrap text-gray-900">
            {CANONICAL_DAYS.map((day) => (
              <label key={day} className="flex items-center">
                <input
                  type="checkbox"
                  checked={selectedDays.includes(day)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      // add and keep canonical order
                      const next = Array.from(new Set([...selectedDays, day]));
                      next.sort((a, b) => CANONICAL_DAYS.indexOf(a) - CANONICAL_DAYS.indexOf(b));
                      setSelectedDays(next);
                    } else {
                      setSelectedDays(selectedDays.filter(d => d !== day));
                    }
                  }}
                  className="mr-1"
                />
                {day}
              </label>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Subject Management */}
      <DragDropContext onDragEnd={handleDragEnd}>
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="mb-8 p-6 bg-white rounded-xl shadow-lg"
      >
        <h2 className="text-xl font-semibold mb-4 text-blue-900">จัดการรายวิชา</h2>
        <div className="grid grid-cols-4 gap-4 mb-4">
          <input
            placeholder="รหัสวิชา"
            value={newSubject.code}
            onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })}
            className="border border-blue-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow w-full text-gray-900"
          />
          <input
            placeholder="ชื่อวิชา"
            value={newSubject.name}
            onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
            className="border border-blue-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow w-full text-gray-900"
          />
          <input
            placeholder="อาจารย์ผู้สอน"
            value={newSubject.teacher}
            onChange={(e) => setNewSubject({ ...newSubject, teacher: e.target.value })}
            className="border border-blue-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow w-full text-gray-900"
          />
            <button
            onClick={handleAddSubject}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl shadow-md transition-colors"
          >
            เพิ่มวิชา
          </button>
          <button
  onClick={generateAISchedule}
  className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl shadow-md transition-colors"
>
  🤖 ให้ AI จัดตาราง
</button>
        </div>

        {/* Subject List */}
        <Droppable droppableId="subjects" direction="horizontal">
          {(provided) => (
            <div
              {...provided.droppableProps}
              ref={provided.innerRef}
              className="flex flex-wrap gap-4"
            >
              {subjects.map((subject, index) => (
                <Draggable key={subject.id} draggableId={subject.id} index={index}>
                  {(provided) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      className="p-6 rounded-lg shadow-md border border-gray-100 cursor-move hover:shadow-lg transition-shadow w-40 flex flex-col items-center text-center"
                      style={{
                        backgroundColor: 'white',
                        ...provided.draggableProps.style
                      }}
                    >
                      <div className="font-semibold text-base text-gray-900 mb-1">{subject.code}</div>
                      <div className="text-sm text-gray-900">{subject.name}</div>
                      <div className="text-xs text-gray-700 mt-1">{subject.teacher}</div>
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
  </motion.div>

      {/* Timetable */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-white rounded-xl shadow-lg overflow-auto"
      >
        <div className="p-6">
          <h2 className="text-xl font-semibold mb-4 text-blue-900">ตารางเรียน</h2>
            <div className="w-full border border-blue-100 rounded-lg overflow-hidden">
              <table className="w-full">
                    <thead>
                      <tr className="bg-blue-600 text-white">
                        <th className="border-r border-blue-500 p-3"></th>
                        {Array.from(new Set(timeSlots.map(slot => slot.time))).map(time => (
                          <th key={time} className="border-r border-blue-500 p-3 text-center">{time}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDays.map((day) => (
                        <tr key={day} className="hover:bg-gray-50">
                          <td className="border p-3 text-center font-medium text-gray-900 bg-gray-50">{day}</td>
                          {Array.from(new Set(timeSlots.map((slot) => slot.time))).map((timeValue) => {
                            const droppableId = `${day}-${timeValue}`;
                            const currentSlot = timeSlots.find((s) => s.time === timeValue && s.day === day);
                            // skip merged marker cells (they are represented by previous root cell with colSpan)
                            if (currentSlot?.merged) return null;

                            const colSpan = currentSlot?.colSpan && currentSlot.colSpan > 1 ? currentSlot.colSpan : undefined;
                            const subjectData = currentSlot?.subjectId ? subjects.find((s) => s.id === currentSlot.subjectId) : null;

                            return (
                              <Droppable key={droppableId} droppableId={droppableId}>
                                {(cellProvided) => (
                                  <td
                                    ref={cellProvided.innerRef}
                                    {...cellProvided.droppableProps}
                                    className="border px-4 align-top relative min-h-[120px]"
                                    {...(colSpan ? { colSpan } : {})}
                                  >
                                    {subjectData && (
                                      <div
                                        onClick={() => handleRemoveSubject(day, timeValue)}
                                        className="flex items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors p-4"
                                      >
                                        <div className="text-center w-full">
                                          <div className="font-medium text-gray-900 text-base">{subjectData.code}</div>
                                          <div className="text-gray-700 text-sm">{subjectData.name}</div>
                                          <div className="text-gray-600 text-sm">{subjectData.teacher}</div>
                                        </div>
                                      </div>
                                    )}
                                    {cellProvided.placeholder}
                                  </td>
                                )}
                              </Droppable>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
        </div>
      </motion.div>
      </DragDropContext>
    </div>
  );
}
