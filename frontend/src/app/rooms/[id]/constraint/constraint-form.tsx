"use client";

import { Check, ChevronLeft, Home, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";

import type { BodyPart, ConstraintAnswers, Session } from "@/lib/api";
import { ApiError, SESSION_KEY, fetcher, putConstraint } from "@/lib/api";
import { BigButton } from "@/components/ui/big-button";
import { ErrorNotice } from "@/components/ui/error-notice";
import { BodyFigure } from "@/components/question/body-figure";
import { ChoiceTile } from "@/components/question/choice-tile";
import { cn } from "@/lib/utils";

const COMPLETED_MESSAGE =
  "回答をお預かりしました。内容は誰にも表示されません。";
const ALREADY_ANSWERED_MESSAGE =
  "すでに回答済みです。内容は誰にも表示されません。";

const BODY_PARTS: { part: BodyPart; label: string }[] = [
  { part: "eye", label: "目" },
  { part: "shoulder", label: "かた" },
  { part: "lower_back", label: "こし" },
  { part: "knee", label: "ひざ" },
  { part: "foot", label: "あし" },
];

const PART_LEVELS = ["すこし", "ときどき", "ずっと"] as const;

const WALK_OPTIONS = [
  { label: "10分ぐらい", value: 10 },
  { label: "30分ぐらい", value: 30 },
  { label: "1時間以上", value: 60 },
];

const STAIR_OPTIONS = [
  { label: "手すりが要る", value: false },
  { label: "手すりがなくても大丈夫", value: true },
];

const TOILET_OPTIONS = [
  { label: "近くにあると安心", value: true },
  { label: "特にない", value: false },
];

const HEARING_OPTIONS = [
  { label: "ゆっくり話してほしい", value: true },
  { label: "特にない", value: false },
];

const BREAK_OPTIONS = [
  { label: "30分ごと", value: 30 },
  { label: "60分ごと", value: 60 },
  { label: "90分ごと", value: 90 },
  { label: "その都度", value: 180 },
];

type RoomResponse = {
  room_id: string;
  my_answered: boolean;
  answered_count: number;
  phase: string;
};

function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? "回答を送れませんでした。もう一度お試しください。"
    : "つながりませんでした。電波の良い場所でお試しください。";
}

export function ConstraintForm({ roomId }: { roomId: string }) {
  const router = useRouter();
  const roomKey = `/rooms/${roomId}`;
  const { data: session } = useSWR<Session>(SESSION_KEY, fetcher);
  const { data: room } = useSWR<RoomResponse>(roomKey, fetcher);

  const [selectedParts, setSelectedParts] = useState<BodyPart[]>([]);
  const [partLevels, setPartLevels] = useState<Partial<Record<BodyPart, string>>>({});
  const [walk, setWalk] = useState(30);
  const [stairsOk, setStairsOk] = useState(true);
  const [toiletFrequent, setToiletFrequent] = useState(false);
  const [hearingSupport, setHearingSupport] = useState(false);
  const [breakEvery, setBreakEvery] = useState(90);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const alreadyAnswered = room?.my_answered ?? false;
  const hasProfile = session?.has_profile ?? false;

  if (completed || alreadyAnswered) {
    return (
      <main className="flex min-h-screen w-full flex-col bg-ground">
        <div className="mx-auto flex w-full max-w-[600px] grow flex-col items-center justify-center px-6">
        <div className="w-full rounded-[28px] border-2 border-line bg-surface p-8 text-center shadow-sm">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-good-tint text-good">
            <Check aria-hidden="true" className="size-9" />
          </span>
          <p className="mt-6 text-[20px] font-bold leading-relaxed text-ink">
            {alreadyAnswered && !completed
              ? ALREADY_ANSWERED_MESSAGE
              : (completed ?? COMPLETED_MESSAGE)}
          </p>
          <div className="mt-8">
            <BigButton
              variant="primary"
              icon={<Home aria-hidden="true" className="size-7" />}
              onClick={() => router.push("/")}
            >
              ホームへもどる
            </BigButton>
</div>
         </div>
      </div>
    </main>
  );
}

  function togglePart(part: BodyPart) {
    setSelectedParts((prev) =>
      prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part],
    );
  }

  async function submitAnswers() {
    setError(null);
    setSubmitting(true);
    try {
      const answers: ConstraintAnswers = {
        walk_limit_min: walk,
        stairs_ok: stairsOk,
        toilet_frequent: toiletFrequent,
        hearing_support: hearingSupport,
        break_every_min: breakEvery,
      };
      const result = await putConstraint(roomId, {
        source: "tap",
        tapped_parts: selectedParts,
        answers,
        save_to_profile: true,
      });
      setCompleted(result.message || COMPLETED_MESSAGE);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitUseMyProfile() {
    setError(null);
    setSubmitting(true);
    try {
      const result = await putConstraint(roomId, { use_my_profile: true });
      setCompleted(result.message || COMPLETED_MESSAGE);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col bg-ground">
      <header className="border-b-2 border-line bg-surface">
        <div className="mx-auto flex w-full max-w-[1080px] items-center gap-2 px-4 py-2">
          <Link
            href="/"
            aria-label="もどる"
            className="-ml-2 inline-flex size-11 items-center justify-center rounded-full text-primary"
          >
            <ChevronLeft aria-hidden="true" className="size-7" />
          </Link>
          <h1 className="flex-1 font-head text-[22px] font-bold text-ink">
            からだの調子
          </h1>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1080px] grow px-5 pb-10 pt-6">
        <div className="flex flex-col items-start gap-4">
          <div className="flex w-full flex-wrap items-center justify-end gap-3">
            <BigButton
              variant="secondary"
              aria-label="とばす（上部）"
              disabled={submitting}
              onClick={submitAnswers}
              className="w-auto whitespace-nowrap px-6 py-3 !text-[18px]"
            >
              とばす
            </BigButton>
            <BigButton
              variant="primary"
              aria-label="つぎへ（上部）"
              disabled={submitting}
              onClick={submitAnswers}
              className="w-auto whitespace-nowrap px-8 py-3 !text-[20px]"
            >
              つぎへ
            </BigButton>
          </div>
          <h2 className="font-head text-[32px] font-bold leading-tight text-ink sm:text-[34px]">
            からだの調子を おしえてください
          </h2>
          <p className="text-[18px] leading-[30px] text-ink-soft">
            気になるところを 図の上で おしてください。答えは まとめて使われ、だれの答えかは
            ほかの人に わかりません。
          </p>
        </div>

        {hasProfile && (
          <div className="mt-6">
            <BigButton
              variant="primary"
              disabled={submitting}
              onClick={submitUseMyProfile}
            >
              前回と同じで回答する
            </BigButton>
          </div>
        )}

        {error && (
          <div className="mt-6">
            <ErrorNotice message={error} />
          </div>
        )}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          <section className="flex w-full flex-col items-center gap-4 rounded-[20px] border-[3px] border-line bg-surface p-7">
            <h3 className="w-full text-center font-head text-[26px] font-bold leading-snug text-ink">
              痛い・つらい ところは ありますか？
            </h3>
            <BodyFigure selected={selectedParts} onToggle={togglePart} />
            <p className="w-full text-center text-[18px] leading-[28px] text-ink-soft">
              あてはまるところが なければ、そのまま つぎへ すすんでください。
            </p>
          </section>

          <SectionList>
            {selectedParts.length > 0 && (
              <section className="flex flex-col gap-4 rounded-[20px] border-[3px] border-line bg-surface p-[26px]">
                <h4 className="font-head text-[25px] font-bold leading-snug text-ink">
                  えらんだ ところ
                </h4>
                <div className="flex flex-col gap-4">
                  {selectedParts.map((part) => {
                    const label =
                      BODY_PARTS.find((p) => p.part === part)?.label ?? part;
                    const level = partLevels[part];
                    return (
                      <div
                        key={part}
                        className="flex flex-col gap-3 rounded-[14px] bg-accent-tint p-[18px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-head text-[24px] font-bold text-accent">
                            {label}
                          </span>
                          <button
                            type="button"
                            aria-label={`${label}を削除`}
                            onClick={() => togglePart(part)}
                            className="-m-1 inline-flex items-center justify-center p-1 text-accent"
                          >
                            <X aria-hidden="true" className="size-[26px]" />
                          </button>
                        </div>
                        <div
                          className="flex items-stretch gap-2"
                          role="group"
                          aria-label={`${label}の強さ`}
                        >
                          {PART_LEVELS.map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              aria-pressed={level === lvl}
                              onClick={() =>
                                setPartLevels((prev) => ({
                                  ...prev,
                                  [part]: lvl,
                                }))
                              }
                              className={cn(
                                "flex-1 rounded-full border-[3px] px-2 py-3 text-[19px] font-bold transition",
                                level === lvl
                                  ? "border-accent bg-accent text-white"
                                  : "border-frame bg-white text-ink-soft",
                              )}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <SectionCard title="休まずに 歩けるのは？">
              {WALK_OPTIONS.map((o) => (
                <ChoiceTile
                  key={o.label}
                  value={String(o.value)}
                  label={o.label}
                  selected={walk === o.value}
                  onSelect={() => setWalk(o.value)}
                />
              ))}
            </SectionCard>

            <SectionCard title="階段は 大丈夫ですか？">
              {STAIR_OPTIONS.map((o) => (
                <ChoiceTile
                  key={o.label}
                  value={String(o.value)}
                  label={o.label}
                  selected={stairsOk === o.value}
                  onSelect={() => setStairsOk(o.value)}
                />
              ))}
            </SectionCard>

            <SectionCard title="お手洗いは？">
              {TOILET_OPTIONS.map((o) => (
                <ChoiceTile
                  key={o.label}
                  value={String(o.value)}
                  label={o.label}
                  selected={toiletFrequent === o.value}
                  onSelect={() => setToiletFrequent(o.value)}
                />
              ))}
            </SectionCard>

            <SectionCard title="お話の聞こえ方は？">
              {HEARING_OPTIONS.map((o) => (
                <ChoiceTile
                  key={o.label}
                  value={String(o.value)}
                  label={o.label}
                  selected={hearingSupport === o.value}
                  onSelect={() => setHearingSupport(o.value)}
                />
              ))}
            </SectionCard>

            <SectionCard title="休憩は、どのぐらいの間隔がいいですか？">
              {BREAK_OPTIONS.map((o) => (
                <ChoiceTile
                  key={o.label}
                  value={String(o.value)}
                  label={o.label}
                  selected={breakEvery === o.value}
                  onSelect={() => setBreakEvery(o.value)}
                />
              ))}
            </SectionCard>
          </SectionList>
        </div>

        <div className="mt-8 space-y-3">
          <BigButton
            variant="primary"
            disabled={submitting}
            onClick={submitAnswers}
          >
            つぎへ
          </BigButton>
          <BigButton
            variant="secondary"
            disabled={submitting}
            onClick={submitAnswers}
          >
            とばす（わからないので とばす）
          </BigButton>
          <p className="pt-2 text-center text-[17px] text-ink-soft">
            回答は匿名で集計します。だれの答えかは表示されません。
          </p>
        </div>
      </div>
    </main>
  );
}

function SectionList({ children }: { children: React.ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[28px] border-2 border-line bg-surface p-6 shadow-sm">
      <h4 className="font-head text-[22px] font-bold leading-snug text-ink">
        {title}
      </h4>
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}