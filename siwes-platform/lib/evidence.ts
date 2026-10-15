export type EvidenceImage = { name: string; dataUrl: string; date: string };

function monday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return NaN;
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.getTime();
}

function extractPayload(dataUrl: string): string | null {
  const idx = dataUrl.indexOf(",");
  if (idx === -1) return null;
  const content = dataUrl.slice(idx + 1).trim();
  return content.length > 0 ? content : null;
}

/** Returns the original training week when a photo is reused in another week. */
export function duplicateEvidenceWeek(existing: EvidenceImage[], candidate: EvidenceImage, trainingStart: string): number | null {
  const candidateWeek = monday(candidate.date);
  const startWeek = monday(trainingStart);
  if (!Number.isFinite(candidateWeek) || !Number.isFinite(startWeek)) return null;

  const candidateName = candidate.name.trim().toLowerCase();
  const candPayload = extractPayload(candidate.dataUrl);
  const candRawUrl = candidate.dataUrl.trim();

  const duplicate = existing.find((image) => {
    const imageWeek = monday(image.date);
    if (!Number.isFinite(imageWeek) || imageWeek === candidateWeek) return false;

    const imageName = image.name.trim().toLowerCase();
    const sameName = candidateName.length > 0 && imageName === candidateName;

    const imgPayload = extractPayload(image.dataUrl);
    const sameContentPayload = Boolean(candPayload && imgPayload && candPayload === imgPayload);

    const imgRawUrl = image.dataUrl.trim();
    const sameExactUrl = Boolean(candRawUrl.length > 0 && imgRawUrl === candRawUrl);

    return sameName || sameContentPayload || sameExactUrl;
  });
  if (!duplicate) return null;
  return Math.max(1, Math.floor((monday(duplicate.date) - startWeek) / 604_800_000) + 1);
}

