/**
 * 獨立天賦模擬器記憶體狀態（不寫入角色存檔）。
 * 每職業獨立計算預算，各分類共用同一份職業點數。
 */

import { computed, signal } from '@angular/core';
import { isJobId, JobId } from '@game/jobs';
import {
  allocateTalent, deallocateTalent,
  getTotalSpentPoints,
  TALENT_JOB_META,
  type TalentAllocationMap
} from '@game/skills';
import type { TalentBoardMode } from '@web/ui/talent-tree';

export const CALCULATOR_MAX_JOB_LEVEL = 50;

/** 建立天賦計算器的記憶體配點狀態。 */
export function createTalentCalculatorStore(initialJobId: JobId = JobId.Swordsman) {
  const selectedJobId = signal<JobId>(initialJobId);
  const mode = signal<TalentBoardMode>('add');
  const allocationsByJob = signal<Readonly<Record<string, Readonly<Record<string, number>>>>>({});

  const currentAllocations = computed<TalentAllocationMap>(
    () => allocationsByJob()[selectedJobId()] ?? {},
  );

  const spentPoints = computed<number>(() =>
    getTotalSpentPoints(currentAllocations(), selectedJobId()),
  );

  function selectJob(jobId: string): void {
    if (!isJobId(jobId) || !(jobId in TALENT_JOB_META)) return;
    selectedJobId.set(jobId);
  }

  function setMode(nextMode: TalentBoardMode): void {
    mode.set(nextMode);
  }

  /** 試算時仍檢查職業、預算及技能前置。 */
  function allocate(talentId: string): boolean {
    const jobId = selectedJobId();
    const res = allocateTalent(
      talentId,
      jobId,
      CALCULATOR_MAX_JOB_LEVEL,
      currentAllocations(),
      undefined, undefined, runeKeys,
    );
    if (!res.changed) return false;
    allocationsByJob.update((prev) => ({ ...prev, [jobId]: res.talents }));
    return true;
  }

  function deallocate(talentId: string): boolean {
    const jobId = selectedJobId();
    const res = deallocateTalent(talentId, currentAllocations());
    if (!res.changed) return false;
    allocationsByJob.update((prev) => ({ ...prev, [jobId]: res.talents }));
    return true;
  }

  function resetCurrentJob(): void {
    const jobId = selectedJobId();
    allocationsByJob.update((prev) => {
      if (!(jobId in prev)) return prev;
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  }

  return {
    selectedJobId,
    mode,
    allocationsByJob,
    currentAllocations,
    spentPoints,
    selectJob,
    setMode,
    allocate,
    deallocate,
    resetCurrentJob,
  };
}
