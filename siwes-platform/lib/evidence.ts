export type EvidenceImage = { name: string; dataUrl: string; date: string };

function monday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return NaN;
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.getTime();
}

/** Returns the original training week when a photo is reused in another week. */
export function duplicateEvidenceWeek(existing: EvidenceImage[], candidate: EvidenceImage, trainingStart: string): number | null {
  const candidateWeek = monday(candidate.date);
  const startWeek = monday(trainingStart);
  if (!Number.isFinite(candidateWeek) || !Number.isFinite(startWeek)) return null;
  const duplicate = existing.find((image) => {
    const imageWeek = monday(image.date);
    return Number.isFinite(imageWeek) && imageWeek !== candidateWeek &&
      (image.name.trim().toLowerCase() === candidate.name.trim().toLowerCase() || image.dataUrl.split(",")[1] === candidate.dataUrl.split(",")[1]);
  });
  if (!duplicate) return null;
  return Math.max(1, Math.floor((monday(duplicate.date) - startWeek) / 604_800_000) + 1);
}
