import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { getWorkSessions, addWorkSession, updateWorkSession, deleteWorkSession } from "../services/workService";
import { getSettings } from "../services/userService";
import type { WorkSession, UserSettings } from "../types";
import { formatMoney, formatINR, formatDateUK, formatHours, monthKey } from "../lib/format";
import { useLiveGbpRate } from "../services/exchangeRateService";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "../components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Plus, Trash2, Search, Briefcase, RefreshCw, Edit2 } from "lucide-react";

export const Route = createFileRoute("/work")({
  component: WorkPage,
});

function WorkPage() {
  const { user } = useAuth();
  const uid = user?.uid;

  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(monthKey());
  const [nowTime, setNowTime] = useState<Date>(() => new Date());

  useEffect(() => {
    // Update every minute so upcoming hours till month end refreshes every hour automatically
    const timer = setInterval(() => {
      setNowTime(new Date());
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const gbpRate = useLiveGbpRate(settings?.gbpToInrRate);
  
  // Dialog state
  const [isOpen, setIsOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [workDate, setWorkDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [checkIn, setCheckIn] = useState("09:00");
  const [checkOut, setCheckOut] = useState("17:00");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [hourlyRate, setHourlyRate] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const data = await getWorkSessions(uid);
      setSessions(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!uid) return;
    getSettings(uid).then(s => {
      if (s) setSettings(s);
    });
    loadData();
  }, [uid]);

  const resetForm = () => {
    setEditingId(null);
    setCompanyName(""); setWorkDate(new Date().toISOString().slice(0, 10)); 
    setCheckIn("09:00"); setCheckOut("17:00"); setBreakMinutes("0"); 
    setHourlyRate(""); setNotes("");
  };

  const handleEdit = (s: WorkSession) => {
    setEditingId(s.id);
    setCompanyName(s.companyName);
    setWorkDate(s.workDate);
    setCheckIn(s.checkIn);
    setCheckOut(s.checkOut);
    setBreakMinutes(s.breakMinutes.toString());
    setHourlyRate(s.hourlyRate.toString());
    setNotes(s.notes || "");
    setIsOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setIsSubmitting(true);
    try {
      const input = {
        companyName,
        workDate,
        checkIn,
        checkOut,
        breakMinutes: parseInt(breakMinutes) || 0,
        hourlyRate: parseFloat(hourlyRate) || 0,
        notes
      };
      if (editingId) {
        await updateWorkSession(uid, editingId, input);
      } else {
        await addWorkSession(uid, input);
      }
      setIsOpen(false);
      resetForm();
      loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!uid) return;
    if (confirm("Delete this work session?")) {
      await deleteWorkSession(uid, id);
      loadData();
    }
  };

  const availableMonths = Array.from(new Set([
    monthKey(),
    ...sessions.map(s => s.workDate.slice(0, 7))
  ])).sort((a, b) => b.localeCompare(a));

  const filteredSessions = sessions.filter(s => 
    s.companyName.toLowerCase().includes(searchTerm.toLowerCase()) &&
    s.workDate.startsWith(selectedMonth)
  );

  const totalEarnings = filteredSessions.reduce((acc, s) => acc + s.earnings, 0);
  const totalHours = filteredSessions.reduce((acc, s) => acc + s.workedHours, 0);
  const allTimeEarnings = sessions.reduce((acc, s) => acc + s.earnings, 0);
  const allTimeHours = sessions.reduce((acc, s) => acc + s.workedHours, 0);

  // Upcoming hours: scheduled shift hours left from right now till month end (updates every hour)
  const todayStr = `${nowTime.getFullYear()}-${String(nowTime.getMonth() + 1).padStart(2, "0")}-${String(nowTime.getDate()).padStart(2, "0")}`;
  const nowMinutes = nowTime.getHours() * 60 + nowTime.getMinutes();

  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };

  let upcomingShiftHours = 0;
  let upcomingShiftsCount = 0;

  for (const s of filteredSessions) {
    if (s.workDate > todayStr) {
      upcomingShiftHours += s.workedHours;
      upcomingShiftsCount++;
    } else if (s.workDate === todayStr) {
      const startMin = toMin(s.checkIn);
      let endMin = toMin(s.checkOut);
      if (endMin <= startMin) endMin += 24 * 60;

      if (nowMinutes <= startMin) {
        upcomingShiftHours += s.workedHours;
        upcomingShiftsCount++;
      } else if (nowMinutes < endMin) {
        const remainingRatio = (endMin - nowMinutes) / Math.max(1, endMin - startMin);
        upcomingShiftHours += s.workedHours * remainingRatio;
        upcomingShiftsCount++;
      }
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Work & Earnings</h1>
          <p className="text-zinc-500 mt-1">Log your shifts and track your income.</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button variant="outline" size="icon" onClick={loadData}>
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Select Month" />
            </SelectTrigger>
            <SelectContent>
              {availableMonths.map(m => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Dialog open={isOpen} onOpenChange={(o) => { setIsOpen(o); if(!o) resetForm(); }}>
            <DialogTrigger asChild>
              <Button className="flex-1 sm:flex-none"><Plus className="w-4 h-4 mr-2" /> Add Shift</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <form onSubmit={handleSubmit}>
                <DialogHeader><DialogTitle>{editingId ? "Edit Work Session" : "Add Work Session"}</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Company Name</Label>
                    <Input value={companyName} onChange={e => setCompanyName(e.target.value)} required />
                  </div>
                  <div className="grid gap-2">
                    <Label>Date</Label>
                    <Input type="date" value={workDate} onChange={e => setWorkDate(e.target.value)} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Check In</Label>
                    <Input type="time" value={checkIn} onChange={e => setCheckIn(e.target.value)} required />
                  </div>
                  <div className="grid gap-2">
                    <Label>Check Out</Label>
                    <Input type="time" value={checkOut} onChange={e => setCheckOut(e.target.value)} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Break (minutes)</Label>
                    <Input type="number" min="0" value={breakMinutes} onChange={e => setBreakMinutes(e.target.value)} required />
                  </div>
                  <div className="grid gap-2">
                    <Label>Hourly Rate (£)</Label>
                    <Input type="number" step="0.01" min="0" value={hourlyRate} onChange={e => setHourlyRate(e.target.value)} required placeholder="0.00" />
                    {hourlyRate && !isNaN(parseFloat(hourlyRate)) && (
                      <p className="text-[10px] text-zinc-500">
                        ≈ ₹{(parseFloat(hourlyRate) * gbpRate).toFixed(0)}/hr at ₹{gbpRate.toFixed(2)}/£
                      </p>
                    )}
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>Notes</Label>
                  <Input value={notes} onChange={e => setNotes(e.target.value)} />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSubmitting}>{editingId ? "Save Changes" : "Save Shift"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card className="shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Month's Shifts</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{filteredSessions.length}</div></CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Month's Hours</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatHours(totalHours)}</div></CardContent>
        </Card>
        <Card className="shadow-sm border-l-4 border-l-blue-500">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Upcoming Hours</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              {formatHours(upcomingShiftHours)}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {upcomingShiftsCount} {upcomingShiftsCount === 1 ? "shift" : "shifts"} left till month end · updates hourly
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Month's Earnings (£)</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-emerald-600">{formatMoney(totalEarnings)}</div></CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Month's Earnings (₹)</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-emerald-600">{formatINR(totalEarnings, gbpRate)}</div></CardContent>
        </Card>
        <Card
          onClick={() => setIsCompanyModalOpen(true)}
          className="shadow-sm border-l-4 border-l-emerald-500 cursor-pointer hover:border-emerald-400 hover:shadow-md transition-all group"
          title="Click to view total earnings by company"
        >
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium group-hover:text-emerald-600 transition-colors">
              Total Earnings (Until Now)
            </CardTitle>
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
              By Company →
            </span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{formatMoney(allTimeEarnings)}</div>
            <p className="text-xs text-zinc-500 mt-0.5">
              ≈ {formatINR(allTimeEarnings, gbpRate)} · {sessions.length} shifts ({formatHours(allTimeHours)})
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="flex flex-col sm:flex-row justify-between gap-4">
            <CardTitle>History</CardTitle>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-zinc-500" />
              <Input placeholder="Search company..." className="pl-9 w-full sm:w-[250px]" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
             <div className="text-center py-12 text-zinc-500 animate-pulse">Loading work sessions...</div>
          ) : filteredSessions.length === 0 ? (
             <div className="text-center py-12 text-zinc-500">No work sessions found.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Hours</TableHead>
                    <TableHead>Rate</TableHead>
                    <TableHead className="text-right">Earnings</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSessions.map(s => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium whitespace-nowrap">{formatDateUK(s.workDate)}</TableCell>
                      <TableCell>{s.companyName}</TableCell>
                      <TableCell>{formatHours(s.workedHours)}</TableCell>
                      <TableCell>{formatMoney(s.hourlyRate)}/hr</TableCell>
                      <TableCell className="text-right font-bold text-emerald-600 whitespace-nowrap">
                        <div>{formatMoney(s.earnings)}</div>
                        <div className="text-[11px] font-normal text-zinc-400">{formatINR(s.earnings, gbpRate)}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" onClick={() => handleEdit(s)} className="text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 mr-1">
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(s.id)} className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Total Earnings by Company Breakdown Dialog */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 shrink-0">
            <DialogTitle className="text-lg font-bold flex items-center justify-between gap-2">
              <span>Total Earnings by Company</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {formatMoney(allTimeEarnings)} (≈ {formatINR(allTimeEarnings, gbpRate)})
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {(() => {
              const map = new Map<string, { earnings: number; hours: number; shifts: number }>();
              for (const s of sessions) {
                const company = s.companyName?.trim() || "Unknown";
                const cur = map.get(company) || { earnings: 0, hours: 0, shifts: 0 };
                map.set(company, {
                  earnings: cur.earnings + s.earnings,
                  hours: cur.hours + s.workedHours,
                  shifts: cur.shifts + 1,
                });
              }

              const ranked = [...map.entries()]
                .map(([company, stats]) => ({
                  company,
                  ...stats,
                  pct: allTimeEarnings > 0 ? (stats.earnings / allTimeEarnings) * 100 : 0,
                }))
                .sort((a, b) => b.earnings - a.earnings);

              if (ranked.length === 0) {
                return (
                  <div className="py-10 text-center text-sm text-zinc-500">
                    No work shifts recorded yet.
                  </div>
                );
              }

              return ranked.map((item, idx) => (
                <button
                  key={item.company}
                  type="button"
                  onClick={() => {
                    setSearchTerm(item.company);
                    setIsCompanyModalOpen(false);
                  }}
                  className="w-full text-left p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-all space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[11px] font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="font-bold text-zinc-900 dark:text-zinc-100">
                          {item.company}
                        </div>
                        <div className="text-xs text-zinc-500">
                          {item.shifts} {item.shifts === 1 ? "shift" : "shifts"} · {formatHours(item.hours)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatMoney(item.earnings)}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        ≈ {formatINR(item.earnings, gbpRate)} · {item.pct.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.max(2, item.pct)}%` }}
                    />
                  </div>
                </button>
              ));
            })()}
          </div>

          <DialogFooter className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 shrink-0 flex items-center justify-between sm:justify-between">
            <span className="text-xs text-zinc-500">
              Click any company to filter History
            </span>
            <Button size="sm" onClick={() => setIsCompanyModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
