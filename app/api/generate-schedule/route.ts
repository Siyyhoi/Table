import { NextResponse } from "next/server";
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(req: Request) {
  const body = await req.json();
  const { subjects, days, start, end } = body;

  const prompt = `
  ช่วยจัดตารางสอนให้หน่อย โดยใช้ข้อมูลนี้:
  วันเรียน: ${days.join(", ")}
  เวลาเรียน: ${start} - ${end}
  รายวิชา:
  ${subjects.map((s: any) => `- ${s.name} (${s.teacher})`).join("\n")}

  ขอผลลัพธ์เป็น JSON รูปแบบนี้:
  {
    "จันทร์": ["คณิตศาสตร์", "วิทยาศาสตร์", ...],
    "อังคาร": [...],
    ...
  }
  `;

  const completion = await client.chat.completions.create({
    model: "gpt-4o-mini", // รุ่นใหม่ เบาและเร็ว
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
  });

  const text = completion.choices[0].message?.content || "{}";

  // แปลงข้อความที่ตอบกลับเป็น JSON (ถ้าเป็น string)
  try {
    const json = JSON.parse(text);
    return NextResponse.json(json);
  } catch {
    return NextResponse.json({ error: "Invalid JSON from AI", raw: text });
  }
}
