// Candidate exam page (/exam/[token]): progress and navigation helpers. Proctoring rules stay in
// lib/job-applications-store.ts and the page; nothing here changes them.

export function answeredCount(answers: string[]): number {
  return answers.filter(a => a.trim()).length;
}

export function unansweredNumbers(answers: string[], total: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < total; i++) if (!(answers[i] ?? "").trim()) out.push(i + 1);
  return out;
}

/** "Questions 2 and 5" / "Question 3" / "Questions 1, 2 and 4". */
export function listQuestions(nums: number[]): string {
  if (nums.length === 0) return "";
  if (nums.length === 1) return `Question ${nums[0]}`;
  return `Questions ${nums.slice(0, -1).join(", ")} and ${nums[nums.length - 1]}`;
}
