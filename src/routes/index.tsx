import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useDashboardData } from "../hooks/useDashboardData";
import { updateSettings } from "../services/userService";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Progress } from "../components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { monthStatus, generateMotivation, calculateGoalProgress } from "../lib/calc";
import { formatMoney, formatINR, formatDateUK, getStoredGbpRate, setStoredGbpRate, monthKey, todayISO } from "../lib/format";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { PoundSterling, TrendingUp, TrendingDown, Clock, PiggyBank, Calendar, Wallet, Landmark, Edit2, AlertCircle, ArrowLeftRight, ChevronRight, RefreshCw, Trophy, RotateCcw } from "lucide-react";
import { syncLiveGbpToInrRate, useLiveGbpRate } from "../services/exchangeRateService";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { user, firebaseError } = useAuth();
  
  if (firebaseError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-4 dark:bg-zinc-950">
        <div className="w-full max-w-2xl space-y-6 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl text-red-600">
            Firebase Not Configured
          </h1>
          <p className="mx-auto max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
            The application is missing Firebase credentials. Please add your VITE_FIREBASE_API_KEY and other configuration variables to your .env file to continue.
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-4 dark:bg-zinc-950">
        <div className="w-full max-w-3xl space-y-8 text-center">
          <div className="space-y-6">
            <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">
              <span className="text-emerald-500">£</span> PoundsTracker
            </h1>
            <p className="mx-auto max-w-2xl text-xl text-zinc-600 dark:text-zinc-400">
              The smartest way to manage your finances. Create an account today or log in to continue.
            </p>
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link to="/login">
                <Button size="lg" className="w-full sm:w-auto h-12 px-8">
                  Sign in
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="lg" variant="outline" className="w-full sm:w-auto h-12 px-8">
                  Create account
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <Dashboard user={user} />;
}

function Dashboard({ user }: { user: any }) {
  const { summary, sessions, settings, setSettings, loading, error } = useDashboardData();
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [bankBalanceInput, setBankBalanceInput] = useState("");
  const [isGoalsModalOpen, setIsGoalsModalOpen] = useState(false);
  const [hoursGoalInput, setHoursGoalInput] = useState("");
  const [earningsGoalInput, setEarningsGoalInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoalCompletedPopupOpen, setIsGoalCompletedPopupOpen] = useState(false);
  const [isResettingGoals, setIsResettingGoals] = useState(false);

  // Present GBP Exchange Rate State (automatically synced live)
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const currentGbpRate = useLiveGbpRate(settings?.gbpToInrRate);
  const [rateInput, setRateInput] = useState(currentGbpRate.toString());
  const [isSavingRate, setIsSavingRate] = useState(false);
  const [isSyncingLiveRate, setIsSyncingLiveRate] = useState(false);

  useEffect(() => {
    setRateInput(currentGbpRate.toString());
  }, [currentGbpRate]);

  const handleRefreshLiveRate = async () => {
    if (!user?.uid) return;
    setIsSyncingLiveRate(true);
    try {
      const live = await syncLiveGbpToInrRate(user.uid);
      if (live) {
        if (settings && setSettings) {
          setSettings({ ...settings, gbpToInrRate: live });
        }
        toast.success(`Synced live rate: £1 = ₹${live.toFixed(2)}`);
      } else {
        toast.error("Could not fetch live exchange rate");
      }
    } finally {
      setIsSyncingLiveRate(false);
    }
  };

  const handleRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) return;
    const parsed = parseFloat(rateInput);
    if (isNaN(parsed) || parsed <= 0) return;

    setIsSavingRate(true);
    try {
      await updateSettings(user.uid, { gbpToInrRate: parsed });
      setStoredGbpRate(parsed);
      if (settings && setSettings) setSettings({ ...settings, gbpToInrRate: parsed });
      setIsRateModalOpen(false);
    } catch (err) {
      console.error("Failed to update GBP rate:", err);
    } finally {
      setIsSavingRate(false);
    }
  };

  const handleBankBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const val = Number(bankBalanceInput);
      await updateSettings(user.uid, { bankBalance: val });
      if (settings && setSettings) setSettings({ ...settings, bankBalance: val });
      setIsBankModalOpen(false);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoalsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const h = Number(hoursGoalInput);
      const m = Number(earningsGoalInput);
      const goalPatch = {
        monthlyHoursTarget: h,
        monthlyEarningsTarget: m,
        monthlyGoalStartDate: todayISO(),
        monthlyGoalUpdatedAt: new Date().toISOString(),
      };
      await updateSettings(user.uid, goalPatch);
      if (settings && setSettings) setSettings({ ...settings, ...goalPatch });
      setIsGoalsModalOpen(false);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse text-zinc-500">Loading your dashboard...</div>
      </div>
    );
  }

  const now = new Date();
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const goalProgress = calculateGoalProgress(
    sessions,
    monthKey(),
    settings?.monthlyGoalStartDate,
    settings?.monthlyGoalUpdatedAt,
  );

  const hourMotivation = generateMotivation({
    currentHours: goalProgress.goalHours,
    targetHours: settings?.monthlyHoursTarget || 0,
    currentEarnings: goalProgress.goalEarnings,
    targetEarnings: settings?.monthlyEarningsTarget || 0,
    daysRemaining: Math.max(0, lastDayOfMonth - now.getDate()),
  });

  const targetHours = settings?.monthlyHoursTarget || 0;
  const targetEarnings = settings?.monthlyEarningsTarget || 0;
  const isHoursGoalCompleted = targetHours > 0 && goalProgress.goalHours >= targetHours;
  const isEarningsGoalCompleted = targetEarnings > 0 && goalProgress.goalEarnings >= targetEarnings;
  const isAnyGoalCompleted = isHoursGoalCompleted || isEarningsGoalCompleted;
  const completionKey = `${settings?.monthlyGoalUpdatedAt || "none"}_${targetHours}_${targetEarnings}`;

  useEffect(() => {
    if (!loading && isAnyGoalCompleted && typeof window !== "undefined") {
      const dismissedKey = localStorage.getItem("pt_dismissed_goal_completion_key");
      if (dismissedKey !== completionKey) {
        setIsGoalCompletedPopupOpen(true);
      }
    }
  }, [loading, isAnyGoalCompleted, completionKey]);

  const handleDismissGoalPopup = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem("pt_dismissed_goal_completion_key", completionKey);
    }
    setIsGoalCompletedPopupOpen(false);
  };

  const handleResetGoalsNow = async () => {
    if (!user?.uid) return;
    setIsResettingGoals(true);
    try {
      const goalPatch = {
        monthlyGoalStartDate: todayISO(),
        monthlyGoalUpdatedAt: new Date().toISOString(),
      };
      await updateSettings(user.uid, goalPatch);
      if (settings && setSettings) {
        setSettings({ ...settings, ...goalPatch });
      }
      if (typeof window !== "undefined") {
        localStorage.removeItem("pt_dismissed_goal_completion_key");
      }
      setIsGoalCompletedPopupOpen(false);
      setHoursGoalInput((settings?.monthlyHoursTarget || 0).toString());
      setEarningsGoalInput((settings?.monthlyEarningsTarget || 0).toString());
      setIsGoalsModalOpen(true);
      toast.success("Monthly goals progress reset to 0! Set your new targets.");
    } catch (err) {
      console.error("Failed to reset monthly goals:", err);
      toast.error("Failed to reset monthly goals");
    } finally {
      setIsResettingGoals(false);
    }
  };

  const chartData = [
    { name: "Income", amount: summary.monthlyEarnings },
    { name: "Expenses", amount: summary.monthlyExpenses },
  ];

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Database Connection / Permission Issue</AlertTitle>
          <AlertDescription className="space-y-1">
            <p>{error.message || "Failed to load records from Firestore."}</p>
            {error.message?.toLowerCase().includes("permission") && (
              <p className="font-semibold text-xs mt-1">
                Your Firebase Firestore security rules may have expired (the default 30-day Test Mode rule). Please update the rules in your Firebase Console.
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Header with Greeting & Present GBP Price Button */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"},{" "}
            <span className="text-emerald-600 dark:text-emerald-400">{user.displayName?.split(' ')[0] || user.username || "User"}</span>
          </h1>
          <p className="text-lg text-zinc-500 mt-1">{monthStatus(summary.monthlyBalance)}</p>
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={isRateModalOpen} onOpenChange={(o) => {
            setIsRateModalOpen(o);
            if (o) setRateInput(currentGbpRate.toString());
          }}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                className="h-10 px-3.5 border-emerald-500/40 bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 flex items-center gap-2 font-semibold shadow-xs"
              >
                <ArrowLeftRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>1 GBP = ₹{currentGbpRate.toFixed(2)}</span>
                <Edit2 className="w-3.5 h-3.5 opacity-60 ml-0.5" />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[400px]">
              <form onSubmit={handleRateSubmit}>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <ArrowLeftRight className="w-5 h-5 text-emerald-600" />
                    Present GBP Price
                  </DialogTitle>
                  <CardDescription>
                    Set the present 1 GBP to INR price. All upcoming bills, expected income, savings, and earnings update automatically based on this rate.
                  </CardDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="gbp-rate-input">Present Price of 1 GBP (₹)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-400">₹</span>
                      <Input
                        id="gbp-rate-input"
                        type="number"
                        step="0.01"
                        min="1"
                        value={rateInput}
                        onChange={(e) => setRateInput(e.target.value)}
                        className="pl-7 pr-3 text-base font-bold"
                        placeholder="e.g. 110.00"
                        required
                        autoFocus
                      />
                    </div>
                    <p className="text-xs text-zinc-400">
                      Example: If £1 = ₹110.50, enter 110.50.
                    </p>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsRateModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSavingRate} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                    {isSavingRate ? "Updating..." : "Save Present Price"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Present GBP Price Quick Prompt Banner */}
      <Card className="border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent shadow-xs">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-sm">Present GBP Price (Exchange Rate)</h3>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">
                  Live Auto-Sync: ₹{currentGbpRate.toFixed(2)}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Automatically updates to the latest GBP to INR market rate. All savings, work entries, price comparisons, and expenses stay in sync.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefreshLiveRate}
              disabled={isSyncingLiveRate}
              className="h-9 px-3 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shrink-0"
              title="Fetch latest GBP to INR rate now"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isSyncingLiveRate ? "animate-spin" : ""}`} />
              {isSyncingLiveRate ? "Syncing..." : "Sync Live"}
            </Button>
            <form onSubmit={handleRateSubmit} className="flex items-center gap-2 flex-1 sm:flex-initial">
              <div className="relative flex-1 sm:w-28">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-400">
                  ₹
                </span>
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  className="pl-7 pr-2 h-9 text-sm font-bold bg-white dark:bg-zinc-900"
                  placeholder="110.00"
                  required
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingRate}
                className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shrink-0"
              >
                {isSavingRate ? "Saving..." : "Override"}
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Monthly Earnings</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatMoney(summary.monthlyEarnings)}</div>
            <p className="text-xs text-zinc-500 mt-1 flex items-center justify-between">
              <span>+{formatMoney(summary.todayEarnings)} today</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                ≈ {formatINR(summary.monthlyEarnings, currentGbpRate)}
              </span>
            </p>
          </CardContent>
        </Card>
        
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Monthly Expenses</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatMoney(summary.monthlyExpenses)}</div>
            <p className="text-xs text-zinc-500 mt-1">
              ≈ {formatINR(summary.monthlyExpenses, currentGbpRate)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Bank Balance</CardTitle>
            <Landmark className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold">{formatMoney(settings?.bankBalance || 0)}</div>
                <p className="text-xs text-zinc-500 mt-1">
                  ≈ {formatINR(settings?.bankBalance || 0, currentGbpRate)}
                </p>
              </div>
              <Dialog open={isBankModalOpen} onOpenChange={(o) => {
                setIsBankModalOpen(o);
                if (o) setBankBalanceInput((settings?.bankBalance || 0).toString());
              }}>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-zinc-500 hover:text-zinc-900">
                    <Edit2 className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <form onSubmit={handleBankBalanceSubmit}>
                    <DialogHeader><DialogTitle>Update Bank Balance</DialogTitle></DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div className="grid gap-2">
                        <Label>Bank Balance (£)</Label>
                        <Input type="number" step="0.01" value={bankBalanceInput} onChange={e => setBankBalanceInput(e.target.value)} required />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setIsBankModalOpen(false)}>Cancel</Button>
                      <Button type="submit" disabled={isSubmitting}>Save</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-full lg:col-span-4 shadow-sm">
          <CardHeader>
            <CardTitle>Income vs Expenses</CardTitle>
            <CardDescription>Your cashflow this month</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tickFormatter={(value) => `£${value}`}
                />
                <Tooltip 
                  cursor={{fill: 'transparent'}}
                  formatter={(value) => [`£${value}`, 'Amount']}
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                />
                <Bar 
                  dataKey="amount" 
                  radius={[4, 4, 0, 0]}
                  fill="currentColor"
                  className="fill-emerald-500 [&:nth-child(2)]:fill-red-500"
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="col-span-full lg:col-span-3 shadow-sm flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Monthly Goals</CardTitle>
              <CardDescription>
                Counting from {formatDateUK(goalProgress.effectiveStartDate)} – month end
              </CardDescription>
            </div>
            <Dialog open={isGoalsModalOpen} onOpenChange={(o) => {
              setIsGoalsModalOpen(o);
              if (o) {
                setHoursGoalInput((settings?.monthlyHoursTarget || 0).toString());
                setEarningsGoalInput((settings?.monthlyEarningsTarget || 0).toString());
              }
            }}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm"><Edit2 className="h-3 w-3 mr-2" /> Edit</Button>
              </DialogTrigger>
              <DialogContent>
                <form onSubmit={handleGoalsSubmit}>
                  <DialogHeader><DialogTitle>Edit Monthly Goals</DialogTitle></DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label>Working Hours Target</Label>
                      <Input type="number" step="1" value={hoursGoalInput} onChange={e => setHoursGoalInput(e.target.value)} required />
                    </div>
                    <div className="grid gap-2">
                      <Label>Earnings Target (£)</Label>
                      <Input type="number" step="0.01" value={earningsGoalInput} onChange={e => setEarningsGoalInput(e.target.value)} required />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsGoalsModalOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={isSubmitting}>Save</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent className="flex-1 space-y-8">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-zinc-500" />
                  <span className="text-sm font-medium">Working Hours</span>
                </div>
                <span className="text-sm text-zinc-500">
                  {goalProgress.goalHours.toFixed(1)} / {settings?.monthlyHoursTarget || 0} hrs
                </span>
              </div>
              <Progress value={hourMotivation.percent} className="h-2" />
              <p className="text-xs text-zinc-500">{hourMotivation.message}</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PoundSterling className="h-4 w-4 text-zinc-500" />
                  <span className="text-sm font-medium">Earnings Target</span>
                </div>
                <span className="text-sm text-zinc-500">
                  {formatMoney(goalProgress.goalEarnings)} / {formatMoney(settings?.monthlyEarningsTarget || 0)}
                </span>
              </div>
              <Progress 
                value={settings?.monthlyEarningsTarget ? (goalProgress.goalEarnings / settings.monthlyEarningsTarget) * 100 : 0} 
                className="h-2" 
              />
            </div>
            
            {hourMotivation.state === "achieved" && (
               <div className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 p-4 border border-emerald-200 dark:border-emerald-500/20">
                 <h4 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">TARGET ACHIEVED!</h4>
                 <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-1">Incredible work this month. You've hit your goals.</p>
               </div>
            )}
            
            {hourMotivation.state === "exceeded" && (
               <div className="rounded-lg bg-indigo-50 dark:bg-indigo-500/10 p-4 border border-indigo-200 dark:border-indigo-500/20">
                 <h4 className="text-sm font-bold text-indigo-700 dark:text-indigo-400">TARGET EXCEEDED!</h4>
                 <p className="text-xs text-indigo-600 dark:text-indigo-500 mt-1">You've gone above and beyond. Outstanding.</p>
               </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* High Z-Index Monthly Goals Completed Popup */}
      {isGoalCompletedPopupOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <Card className="w-full max-w-md shadow-2xl border-2 border-emerald-500 bg-white dark:bg-zinc-950 animate-in zoom-in-95 duration-200">
            <CardHeader className="text-center space-y-3 pb-2">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-sm">
                <Trophy className="w-8 h-8" />
              </div>
              <CardTitle className="text-xl font-extrabold text-zinc-900 dark:text-zinc-100">
                You Have Completed Monthly Goals!
              </CardTitle>
              <CardDescription className="text-sm">
                Awesome work! You reached your target from {formatDateUK(goalProgress.effectiveStartDate)} until now.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3.5 space-y-1.5 text-sm">
                {targetHours > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-400">Working Hours:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {goalProgress.goalHours.toFixed(1)} / {targetHours} hrs
                    </span>
                  </div>
                )}
                {targetEarnings > 0 && (
                  <div className="flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-400">Earnings Target:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {formatMoney(goalProgress.goalEarnings)} / {formatMoney(targetEarnings)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDismissGoalPopup}
                  className="flex-1"
                >
                  Dismiss
                </Button>
                <Button
                  type="button"
                  onClick={handleResetGoalsNow}
                  disabled={isResettingGoals}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  {isResettingGoals ? "Resetting..." : "Reset Now"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
