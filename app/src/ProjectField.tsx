// Field tabs for a project: schedule, daily logs + issues, punch list, permits & inspections, warranty.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { addWorkdays, completionDate, draftTimeline, onWorkday, shiftFrom, workdaysBetween } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { ProjectView, SubOption } from "./data";
import {
  addInspection, addIssue, addLog, addPermit, addPunch, addWarranty, loadField, saveSchedule, setInspectionResult,
  setIssueStatus, setProjectDates, setPunchDone, setWarrantyStatus, updatePermit, type FieldData, type ScheduleItem,
} from "./fieldData";

export type FieldTab = "schedule" | "field" | "punch" | "permits" | "warranty";

const fmt = (d?: string) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "–");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export function ProjectField({ s, project, subs, canEdit, tab, onNewCO }: {
  s: S; project: ProjectView; subs: SubOption[]; canEdit: boolean; tab: FieldTab; onNewCO: () => void;
}) {
  const theme = useTheme();
  const [d, setD] = useState<FieldData | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const subName = (id?: string) => subs.find((x) => x.id === id)?.name ?? project.subs.find((x) => x.id === id)?.name ?? "No sub";

  const reload = useCallback(async () => {
    if (!canEdit) {
      setD({ schedule: [], logs: [], issues: [], punch: [], permits: [], warranty: [], soldWork: [
        { trade: "demo", quantity: 600, productionPerDay: 1000, subId: "wcp" }, { trade: "concrete", quantity: 300, productionPerDay: 300, subId: "wcp" },
        { trade: "pavers", quantity: 450, productionPerDay: 150, subId: "wcp" }, { trade: "sod", quantity: 1200, productionPerDay: 2000, subId: "dss" }] });
      return;
    }
    try { setD(await loadField(project.id)); } catch (e: any) { setProblem(e.message); }
  }, [project.id, canEdit]);
  useEffect(() => { reload(); }, [reload]);

  const run = async (fn: () => Promise<void>) => {
    setProblem(null);
    if (!canEdit) { setProblem("Sample preview: sign in to save."); return; }
    try { await fn(); await reload(); } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };

  if (!d) return <View style={{ padding: 24 }}><ActivityIndicator color={theme.primary} />{problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}</View>;
  const err = problem && <Text style={[s.badge, s.warn]}>{problem}</Text>;

  if (tab === "schedule") return <Schedule s={s} d={d} subName={subName} canEdit={canEdit} run={run} projectId={project.id} setD={setD} err={err} />;
  if (tab === "field") return <FieldLog s={s} d={d} run={run} projectId={project.id} onNewCO={onNewCO} err={err} />;
  if (tab === "punch") return <Punch s={s} d={d} subs={project.subs.length ? project.subs.map((x) => ({ id: x.id, name: x.name })) : subs} subName={subName} run={run} projectId={project.id} err={err} />;
  if (tab === "permits") return <Permits s={s} d={d} run={run} projectId={project.id} err={err} />;
  return <WarrantyTab s={s} d={d} subName={subName} subs={project.subs.map((x) => ({ id: x.id, name: x.name }))} run={run} projectId={project.id} err={err} />;
}

type Run = (fn: () => Promise<void>) => Promise<void>;

function DateField({ s, label, value, onSave }: { s: S; label: string; value?: string; onSave: (v: string | null) => void }) {
  const theme = useTheme();
  const [v, setV] = useState(value?.slice(0, 10) ?? "");
  useEffect(() => setV(value?.slice(0, 10) ?? ""), [value]);
  return (
    <View style={[s.stat, { minWidth: 200 }]}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, { fontSize: 18 }]}>{fmt(value)}</Text>
      <View style={[s.row, { marginVertical: 4 }]}>
        <TextInput style={[s.input, { paddingVertical: 8 }]} value={v} onChangeText={setV} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted} />
        <Pressable onPress={() => (v === "" ? onSave(null) : isDate(v) ? onSave(v) : null)} style={[s.button, { marginTop: 0, paddingVertical: 8 }]}>
          <Text style={s.buttonText}>Set</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Schedule({ s, d, subName, canEdit, run, projectId, setD, err }: {
  s: S; d: FieldData; subName: (id?: string) => string; canEdit: boolean; run: Run; projectId: string;
  setD: (d: FieldData) => void; err: React.ReactNode;
}) {
  const theme = useTheme();
  const [moving, setMoving] = useState<number | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const done = completionDate(d.schedule);

  const draft = () => {
    const start = d.startDate ?? onWorkday(new Date().toISOString().slice(0, 10));
    const phases = draftTimeline(start, d.soldWork);
    const items: ScheduleItem[] = phases.map((p) => ({ name: p.name, trade: p.trade, subId: p.subId, start: p.start, end: p.end }));
    if (canEdit) run(() => saveSchedule(projectId, items)); else setD({ ...d, schedule: items });
  };
  const move = (i: number) => {
    if (!isDate(moveTo)) return;
    const shifted = shiftFrom(d.schedule, i, moveTo);
    setMoving(null); setMoveTo("");
    if (canEdit) run(() => saveSchedule(projectId, shifted)); else setD({ ...d, schedule: shifted });
  };

  return (
    <View>
      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <DateField s={s} label="Job walk" value={d.jobWalkAt} onSave={(v) => run(() => setProjectDates(projectId, { jobWalkAt: v }))} />
        <DateField s={s} label="Start date" value={d.startDate} onSave={(v) => run(() => setProjectDates(projectId, { startDate: v }))} />
        <View style={[s.stat, { minWidth: 160 }]}>
          <Text style={s.statLabel}>Projected completion</Text>
          <Text style={[s.statValue, { fontSize: 18 }]}>{fmt(done)}</Text>
          {d.schedule.length > 0 && <Text style={s.statLabel}>{workdaysBetween(d.schedule[0]!.start, done!) + 1} workdays</Text>}
        </View>
      </View>
      {err}
      {d.schedule.length === 0 ? (
        <View style={s.card}>
          <Text style={s.body1}>No schedule yet. {d.soldWork.length ? "Draft one from the sold quote using each item's production rate." : "Mark the quote sold first, then draft the schedule from it."}</Text>
          {d.soldWork.length > 0 && <Pressable style={s.button} onPress={draft}><Text style={s.buttonText}>Draft timeline{d.startDate ? "" : " (starting next workday)"}</Text></Pressable>}
        </View>
      ) : (
        <>
          {d.schedule.map((p, i) => (
            <View key={`${p.name}-${i}`} style={s.card}>
              <View style={s.titleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.cardTitle, p.doneAt && { textDecorationLine: "line-through", opacity: 0.6 }]}>{p.name}</Text>
                  <Text style={s.muted}>{subName(p.subId)} · {fmt(p.start)} → {fmt(p.end)} · {workdaysBetween(p.start, p.end) + 1} day(s)</Text>
                </View>
                <Text style={[s.badge, { marginTop: 0 }, p.subConfirmedAt ? s.good : s.notice]}>{p.subConfirmedAt ? "Sub confirmed" : "Not confirmed"}</Text>
              </View>
              {moving === i ? (
                <View style={s.row}>
                  <TextInput style={s.input} value={moveTo} onChangeText={setMoveTo} placeholder="New start YYYY-MM-DD" placeholderTextColor={theme.textMuted} autoFocus />
                  <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => move(i)}><Text style={s.buttonText}>Move</Text></Pressable>
                  <Pressable onPress={() => setMoving(null)}><Text style={[s.link, { marginTop: 12 }]}>Cancel</Text></Pressable>
                </View>
              ) : (
                <View style={[s.row, { marginVertical: 0 }]}>
                  <Pressable onPress={() => { setMoving(i); setMoveTo(p.start); }}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Move (shifts later phases)</Text></Pressable>
                  <Pressable onPress={() => run(() => saveSchedule(projectId, d.schedule.map((x, j) => (j === i ? { ...x, doneAt: x.doneAt ? undefined : new Date().toISOString() } : x))))}>
                    <Text style={[s.link, { marginTop: 8, marginBottom: 0, marginLeft: 16 }]}>{p.doneAt ? "Mark not done" : "Mark done"}</Text>
                  </Pressable>
                  <Pressable onPress={() => run(() => saveSchedule(projectId, d.schedule.map((x, j) => (j === i ? { ...x, subConfirmedAt: x.subConfirmedAt ? undefined : new Date().toISOString() } : x))))}>
                    <Text style={[s.link, { marginTop: 8, marginBottom: 0, marginLeft: 16 }]}>{p.subConfirmedAt ? "Unconfirm" : "Sub confirmed"}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))}
          <View style={s.row}>
            <Pressable style={[s.button, s.buttonGhost]} onPress={draft}><Text style={s.buttonGhostText}>Re-draft from quote</Text></Pressable>
            <Pressable style={[s.button, s.buttonGhost]} onPress={() => run(() => saveSchedule(projectId, [...d.schedule, {
              name: "New phase", start: addWorkdays(done ?? d.startDate ?? new Date().toISOString().slice(0, 10), 1),
              end: addWorkdays(done ?? d.startDate ?? new Date().toISOString().slice(0, 10), 1) }]))}>
              <Text style={s.buttonGhostText}>+ Add phase</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

function FieldLog({ s, d, run, projectId, onNewCO, err }: { s: S; d: FieldData; run: Run; projectId: string; onNewCO: () => void; err: React.ReactNode }) {
  const theme = useTheme();
  const [work, setWork] = useState("");
  const [notes, setNotes] = useState("");
  const [issue, setIssue] = useState("");
  return (
    <View>
      <Text style={s.h2}>Flag an issue</Text>
      <View style={s.card}>
        <TextInput style={[s.input, { flex: 0 }]} value={issue} onChangeText={setIssue} placeholder="What did you find? (e.g. buried concrete under the lawn)" placeholderTextColor={theme.textMuted} />
        <Pressable style={s.button} onPress={() => issue.trim() && run(async () => { await addIssue(projectId, issue); setIssue(""); })}><Text style={s.buttonText}>Flag issue (notifies PM)</Text></Pressable>
      </View>
      {d.issues.map((i) => (
        <View key={i.id} style={s.card}>
          <Text style={[s.body1, i.status === "resolved" && { textDecorationLine: "line-through", opacity: 0.6 }]}>{i.description}</Text>
          <Text style={s.muted}>{fmt(i.createdAt)} · {i.status === "resolved" ? "Resolved" : "Open"}</Text>
          <View style={[s.row, { marginVertical: 0 }]}>
            <Pressable onPress={onNewCO}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Turn into change order</Text></Pressable>
            <Pressable onPress={() => run(() => setIssueStatus(i.id, i.status === "resolved" ? "open" : "resolved"))}>
              <Text style={[s.link, { marginTop: 8, marginBottom: 0, marginLeft: 16 }]}>{i.status === "resolved" ? "Reopen" : "Mark resolved"}</Text>
            </Pressable>
          </View>
        </View>
      ))}
      <Text style={s.h2}>Daily log</Text>
      <View style={s.card}>
        <TextInput style={[s.input, { flex: 0, minHeight: 60 }]} multiline value={work} onChangeText={setWork} placeholder="Work done today" placeholderTextColor={theme.textMuted} />
        <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} value={notes} onChangeText={setNotes} placeholder="Problems or notes (optional)" placeholderTextColor={theme.textMuted} />
        <Pressable style={s.button} onPress={() => work.trim() && run(async () => { await addLog(projectId, work, notes); setWork(""); setNotes(""); })}><Text style={s.buttonText}>Add today's log</Text></Pressable>
      </View>
      {err}
      {d.logs.map((l) => (
        <View key={l.id} style={s.card}>
          <Text style={s.statLabel}>{fmt(l.date)}{l.author ? ` · ${l.author}` : ""}</Text>
          <Text style={s.body1}>{l.workDone}</Text>
          {l.issues ? <Text style={[s.muted, { marginTop: 4 }]}>Notes: {l.issues}</Text> : null}
        </View>
      ))}
    </View>
  );
}

function Punch({ s, d, subs, subName, run, projectId, err }: { s: S; d: FieldData; subs: { id: string; name: string }[]; subName: (id?: string) => string; run: Run; projectId: string; err: React.ReactNode }) {
  const theme = useTheme();
  const [text, setText] = useState("");
  const [sub, setSub] = useState<string | undefined>();
  const open = d.punch.filter((p) => !p.doneAt).length;
  return (
    <View>
      <Text style={s.muted}>{open} open · {d.punch.length - open} done</Text>
      <View style={s.card}>
        <TextInput style={[s.input, { flex: 0 }]} value={text} onChangeText={setText} placeholder="Punch item (e.g. replace cracked paver by gate)" placeholderTextColor={theme.textMuted} />
        <View style={s.rowWrap}>
          {subs.map((x) => (
            <Pressable key={x.id} onPress={() => setSub(sub === x.id ? undefined : x.id)} style={[s.chip, { marginTop: 6 }, sub === x.id && s.chipOn]}>
              <Text style={[s.chipText, sub === x.id && s.chipTextOn]}>{x.name}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable style={s.button} onPress={() => text.trim() && run(async () => { await addPunch(projectId, text, sub); setText(""); })}><Text style={s.buttonText}>Add to punch list</Text></Pressable>
      </View>
      {err}
      {d.punch.map((p) => (
        <View key={p.id} style={[s.card, { flexDirection: "row", gap: 12, alignItems: "flex-start" }]}>
          <Pressable onPress={() => run(() => setPunchDone(p.id, !p.doneAt))} style={[s.checkbox, !!p.doneAt && s.checkboxOn]}>{p.doneAt && <Text style={s.checkmark}>✓</Text>}</Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[s.body1, !!p.doneAt && { textDecorationLine: "line-through", opacity: 0.6 }]}>{p.description}</Text>
            <Text style={s.muted}>{subName(p.subId)}{p.byClient ? " · added by client" : ""}</Text>
            {p.subDoneAt && !p.doneAt && <Text style={[s.badge, s.info]}>Sub says it's done: check it, then tick it off</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

const PERMIT_STEPS = ["not_started", "submitted", "approved", "rejected"] as const;
const label = (v: string) => v.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase());

function Permits({ s, d, run, projectId, err }: { s: S; d: FieldData; run: Run; projectId: string; err: React.ReactNode }) {
  const theme = useTheme();
  const [kind, setKind] = useState("city");
  const [who, setWho] = useState("company");
  return (
    <View>
      <View style={s.card}>
        <Text style={s.statLabel}>Add a permit or HOA approval</Text>
        <View style={s.rowWrap}>
          {["city", "county", "hoa", "other"].map((k) => (
            <Pressable key={k} onPress={() => setKind(k)} style={[s.chip, { marginTop: 6 }, kind === k && s.chipOn]}><Text style={[s.chipText, kind === k && s.chipTextOn]}>{k === "hoa" ? "HOA" : label(k)}</Text></Pressable>
          ))}
        </View>
        <Text style={[s.statLabel, { marginTop: 8 }]}>Handled by</Text>
        <View style={s.rowWrap}>
          {["company", "client", "sub"].map((k) => (
            <Pressable key={k} onPress={() => setWho(k)} style={[s.chip, { marginTop: 6 }, who === k && s.chipOn]}><Text style={[s.chipText, who === k && s.chipTextOn]}>{label(k)}</Text></Pressable>
          ))}
        </View>
        <Pressable style={s.button} onPress={() => run(() => addPermit(projectId, kind, who))}><Text style={s.buttonText}>Add</Text></Pressable>
      </View>
      {err}
      {d.permits.map((p) => (
        <PermitCard key={p.id} s={s} p={p} run={run} theme={theme} />
      ))}
    </View>
  );
}

function PermitCard({ s, p, run, theme }: { s: S; p: FieldData["permits"][number]; run: Run; theme: ReturnType<typeof useTheme> }) {
  const [insp, setInsp] = useState("");
  const [date, setDate] = useState("");
  const [fee, setFee] = useState(p.feeAmount ? String(p.feeAmount / 100) : "");
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{p.kind === "hoa" ? "HOA approval" : `${label(p.kind)} permit`}</Text>
      <Text style={s.muted}>Handled by {p.handledBy}</Text>
      <View style={s.rowWrap}>
        {PERMIT_STEPS.map((st) => (
          <Pressable key={st} onPress={() => run(() => updatePermit(p.id, { status: st }))} style={[s.chip, { marginTop: 6 }, p.status === st && s.chipOn]}>
            <Text style={[s.chipText, p.status === st && s.chipTextOn]}>{label(st)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <TextInput style={s.input} keyboardType="numeric" value={fee} onChangeText={setFee} placeholder="Fee ($), billed to client" placeholderTextColor={theme.textMuted} />
        <Pressable style={[s.button, s.buttonGhost, { marginTop: 0 }]} onPress={() => run(() => updatePermit(p.id, { fee_amount: fee ? Math.round(Number(fee) * 100) : null }))}><Text style={s.buttonGhostText}>Save fee</Text></Pressable>
        <Pressable style={[s.chip, p.feeBilled && s.chipOn, { alignSelf: "center" }]} onPress={() => run(() => updatePermit(p.id, { fee_billed: !p.feeBilled }))}>
          <Text style={[s.chipText, p.feeBilled && s.chipTextOn]}>{p.feeBilled ? "Fee billed ✓" : "Fee not billed"}</Text>
        </Pressable>
      </View>
      {p.kind !== "hoa" && (
        <>
          <Text style={[s.statLabel, { marginTop: 8 }]}>Inspections</Text>
          {p.inspections.map((i) => (
            <View key={i.id} style={[s.titleRow, { paddingVertical: 6 }]}>
              <Text style={s.body1}>{i.name} · {fmt(i.scheduledFor)}</Text>
              <View style={[s.row, { marginVertical: 0 }]}>
                {(["passed", "failed"] as const).map((r) => (
                  <Pressable key={r} onPress={() => run(() => setInspectionResult(i.id, i.result === r ? null : r))}
                    style={[s.chip, i.result === r && { backgroundColor: r === "passed" ? theme.good.bg : theme.warn.bg }]}>
                    <Text style={[s.chipText, i.result === r && { color: r === "passed" ? theme.good.fg : theme.warn.fg, fontWeight: "700" }]}>{label(r)}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          <View style={s.row}>
            <TextInput style={[s.input, { flex: 2 }]} value={insp} onChangeText={setInsp} placeholder="Inspection (e.g. Footing)" placeholderTextColor={theme.textMuted} />
            <TextInput style={s.input} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted} />
            <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => insp.trim() && run(async () => { await addInspection(p.id, insp, isDate(date) ? date : undefined); setInsp(""); setDate(""); })}><Text style={s.buttonText}>Add</Text></Pressable>
          </View>
        </>
      )}
    </View>
  );
}

function WarrantyTab({ s, d, subs, subName, run, projectId, err }: { s: S; d: FieldData; subs: { id: string; name: string }[]; subName: (id?: string) => string; run: Run; projectId: string; err: React.ReactNode }) {
  const theme = useTheme();
  const [text, setText] = useState("");
  const [cat, setCat] = useState("softscape");
  const [sub, setSub] = useState<string | undefined>();
  const completed = d.completedAt?.slice(0, 10);
  const ends = (c: string) => {
    if (!completed) return "starts at completion";
    const dt = new Date(`${completed}T12:00:00`);
    if (c === "softscape") dt.setDate(dt.getDate() + 90); else dt.setFullYear(dt.getFullYear() + 1);
    return `until ${dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  };
  return (
    <View>
      <View style={s.statRow}>
        <View style={s.stat}><Text style={s.statLabel}>Softscape · 90 days</Text><Text style={[s.statValue, { fontSize: 16 }]}>{ends("softscape")}</Text></View>
        <View style={s.stat}><Text style={s.statLabel}>Hardscape & underground · 1 year</Text><Text style={[s.statValue, { fontSize: 16 }]}>{ends("hardscape")}</Text></View>
      </View>
      {!completed && (
        <Pressable style={[s.button, s.buttonGhost, { marginTop: 0, marginBottom: 10 }]} onPress={() => run(() => setProjectDates(projectId, { completed: true }))}>
          <Text style={s.buttonGhostText}>Mark project complete (starts warranty)</Text>
        </Pressable>
      )}
      <View style={s.card}>
        <TextInput style={[s.input, { flex: 0 }]} value={text} onChangeText={setText} placeholder="What's the warranty issue?" placeholderTextColor={theme.textMuted} />
        <View style={s.rowWrap}>
          {["softscape", "hardscape", "underground"].map((c) => (
            <Pressable key={c} onPress={() => setCat(c)} style={[s.chip, { marginTop: 6 }, cat === c && s.chipOn]}><Text style={[s.chipText, cat === c && s.chipTextOn]}>{label(c)}</Text></Pressable>
          ))}
        </View>
        <View style={s.rowWrap}>
          {subs.map((x) => (
            <Pressable key={x.id} onPress={() => setSub(sub === x.id ? undefined : x.id)} style={[s.chip, { marginTop: 6 }, sub === x.id && s.chipOn]}><Text style={[s.chipText, sub === x.id && s.chipTextOn]}>{x.name}</Text></Pressable>
          ))}
        </View>
        <Pressable style={s.button} onPress={() => text.trim() && run(async () => { await addWarranty(projectId, text, cat, sub); setText(""); })}>
          <Text style={s.buttonText}>Log warranty call (routes to PM or GM)</Text>
        </Pressable>
      </View>
      {err}
      {d.warranty.map((w) => (
        <View key={w.id} style={s.card}>
          <Text style={s.body1}>{w.description}</Text>
          <Text style={s.muted}>{label(w.category)} · {subName(w.subId)} · {fmt(w.createdAt)}</Text>
          <View style={s.rowWrap}>
            {["open", "scheduled", "resolved", "denied"].map((st) => (
              <Pressable key={st} onPress={() => run(() => setWarrantyStatus(w.id, st))} style={[s.chip, { marginTop: 6 }, w.status === st && s.chipOn]}>
                <Text style={[s.chipText, w.status === st && s.chipTextOn]}>{label(st)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
