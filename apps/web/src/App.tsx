import { useEffect, useState, type FormEvent, type PropsWithChildren } from "react";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Bell, BriefcaseBusiness, CalendarDays,
  Check, CircleDollarSign, FileUp, LayoutDashboard, LogOut, Menu, Plus,
  Landmark, Repeat2, Search, Settings, ShoppingBag, Tags, Trash2, TrendingUp, Wallet, X,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api, errorMessage, type Account, type Budget, type Category, type RecurringRule, type Transaction, type User } from "./api";
import { useAuth, useToast } from "./contexts";

const money = (value: number | string, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value));
const shortDate = (value: string) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function Protected({ children }: PropsWithChildren) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function GuestOnly({ children }: PropsWithChildren) {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
      <Route element={<Protected><Shell /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/categories" element={<CategoriesPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/recurring" element={<RecurringPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

const authBaseSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().trim().max(80).optional(),
  baseCurrency: z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code").optional(),
});
type AuthFields = z.infer<typeof authBaseSchema>;

function AuthPage({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const schema = authBaseSchema.superRefine((values, context) => {
    if (register && !values.name) context.addIssue({ code: "custom", path: ["name"], message: "Enter your name" });
    if (register && !values.baseCurrency) context.addIssue({ code: "custom", path: ["baseCurrency"], message: "Use a 3-letter currency code" });
  });
  const form = useForm<AuthFields>({ resolver: zodResolver(schema), defaultValues: { name: "", email: "", password: "", baseCurrency: "INR" } });

  const submit = form.handleSubmit(async (values) => {
    try {
      const { data } = await api.post(`/auth/${mode}`, values);
      login(data.data.user as User, data.data.accessToken as string);
      notify(register ? "Your account is ready." : "Welcome back.");
      navigate("/");
    } catch (error) {
      notify(errorMessage(error), "error");
    }
  });

  return (
    <main className="auth-page">
      <div className="auth-brand"><span className="brand-mark"><Wallet size={19} /></span> ClearSpend</div>
      <section className="auth-card">
        <div className="eyebrow">YOUR MONEY, IN FOCUS</div>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p className="muted">{register ? "Build a clearer picture of your finances." : "Sign in to pick up where you left off."}</p>
        <form className="form-stack" onSubmit={submit}>
          {register && <Field label="Name" error={form.formState.errors.name?.message}><input autoComplete="name" {...form.register("name")} placeholder="Your name" /></Field>}
          <Field label="Email address" error={form.formState.errors.email?.message}><input autoComplete="email" type="email" {...form.register("email")} placeholder="you@example.com" /></Field>
          <Field label="Password" error={form.formState.errors.password?.message}><input autoComplete={register ? "new-password" : "current-password"} type="password" {...form.register("password")} placeholder="At least 8 characters" /></Field>
          {register && <Field label="Base currency" error={form.formState.errors.baseCurrency?.message}><input maxLength={3} {...form.register("baseCurrency")} onChange={(event) => form.setValue("baseCurrency", event.target.value.toUpperCase())} /></Field>}
          <button className="button primary wide" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Please wait..." : register ? "Create account" : "Sign in"} <ArrowUpRight size={16} /></button>
        </form>
        <p className="auth-switch">{register ? "Already have an account?" : "New to ClearSpend?"} <Link to={register ? "/login" : "/register"}>{register ? "Sign in" : "Create account"}</Link></p>
      </section>
      <p className="auth-foot">Private by design. Your financial data stays yours.</p>
    </main>
  );
}

function Shell() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const sections = [
    { title: "OVERVIEW", items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard }] },
    { title: "MANAGE", items: [
      { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
      { to: "/budgets", label: "Budgets", icon: CircleDollarSign },
      { to: "/categories", label: "Categories", icon: Tags },
    { to: "/accounts", label: "Accounts", icon: Landmark },
    { to: "/recurring", label: "Recurring", icon: Repeat2 },
    ] },
    { title: "TOOLS", items: [{ to: "/import", label: "Import data", icon: FileUp }] },
  ];
  const titles: Record<string, string> = { "/": "Dashboard", "/transactions": "Transactions", "/budgets": "Budgets", "/categories": "Categories", "/accounts": "Accounts", "/recurring": "Recurring", "/import": "Import data" };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <Link to="/" className="brand"><span className="brand-mark"><Wallet size={19} /></span><span>ClearSpend</span><button aria-label="Close menu" className="icon-button mobile-close" onClick={() => setMobileOpen(false)}><X size={18} /></button></Link>
        <div className="workspace-label">PERSONAL WORKSPACE</div>
        <nav className="side-nav">
          {sections.map((section) => <div className="nav-section" key={section.title}>
            <div className="nav-title">{section.title}</div>
            {section.items.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === "/"} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}><Icon size={18} /><span>{label}</span>{label === "Transactions" && <span className="nav-count">↗</span>}</NavLink>)}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="upgrade-card"><div className="upgrade-icon"><TrendingUp size={18} /></div><strong>Stay on top of it</strong><p>A little clarity goes a long way.</p><Link to="/transactions">View activity <ArrowUpRight size={13} /></Link></div>
          <div className="user-card"><div className="avatar">{user?.name.slice(0, 1).toUpperCase()}</div><div className="user-details"><strong>{user?.name}</strong><span>{user?.baseCurrency} account</span></div><button aria-label="Sign out" className="icon-button" onClick={() => { logout(); notify("You have been signed out."); navigate("/login"); }}><LogOut size={17} /></button></div>
        </div>
      </aside>
      {mobileOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="slash">/</span><strong>{titles[location.pathname] ?? "Dashboard"}</strong></div>
          <div className="topbar-actions"><div className="date-chip"><CalendarDays size={15} /> {new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button></div>
        </header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>;
}

function StatCard({ title, value, note, icon: Icon, tone, change }: { title: string; value: string; note: string; icon: typeof Wallet; tone: string; change?: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{title}</span><span className={`stat-icon ${tone}`}><Icon size={18} /></span></div><div className="stat-value">{value}</div><div className="stat-note">{change && <span className="positive">{change}</span>} {note}</div></div>;
}

function Dashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<{ currency: string; income: number; expenses: number; balance: number; recent: Transaction[] } | null>(null);
  const [cashflow, setCashflow] = useState<Array<{ month: string; income: number; expenses: number }>>([]);
  const [categories, setCategories] = useState<Array<{ name: string; color: string; amount: number }>>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/reports/summary"), api.get("/reports/cashflow"), api.get("/reports/categories"), api.get("/budgets"),
    ]).then(([summaryResponse, cashflowResponse, categoryResponse, budgetResponse]) => {
      setSummary(summaryResponse.data.data);
      setCashflow(cashflowResponse.data.data);
      setCategories(categoryResponse.data.data);
      setBudgets(budgetResponse.data.data);
    }).catch((failure) => setError(errorMessage(failure)));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!summary) return <LoadingState />;
  const currency = summary.currency || user?.baseCurrency || "INR";
  return <>
    <PageTitle eyebrow="MONDAY, MONEY DAY" title="Good to see you." description="Here's how your money is moving this month." action={<Link className="button primary" to="/transactions"><Plus size={16} /> Add transaction</Link>} />
    <div className="stats-grid">
      <StatCard title="Income this month" value={money(summary.income, currency)} note="Money in" icon={ArrowDownLeft} tone="green" change="↑" />
      <StatCard title="Expenses this month" value={money(summary.expenses, currency)} note="Money out" icon={ArrowUpRight} tone="rose" />
      <StatCard title="Net balance" value={money(summary.balance, currency)} note="Income minus expenses" icon={Wallet} tone="violet" />
      <StatCard title="Active budgets" value={String(budgets.length)} note="Keep your goals in sight" icon={CircleDollarSign} tone="amber" />
    </div>
    <div className="dashboard-grid">
      <section className="panel cashflow-panel"><div className="panel-heading"><div><h2>Cash flow</h2><p>Income and spending over time</p></div><div className="chart-legend"><span><i className="legend-income" /> Income</span><span><i className="legend-expense" /> Expenses</span></div></div>
        <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={cashflow} margin={{ top: 10, right: 7, left: -18, bottom: 0 }}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#52c69a" stopOpacity={0.2} /><stop offset="95%" stopColor="#52c69a" stopOpacity={0} /></linearGradient><linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f08e8e" stopOpacity={0.15} /><stop offset="95%" stopColor="#f08e8e" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf0f5" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#98a1b2", fontSize: 11 }} dy={12} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "#98a1b2", fontSize: 11 }} tickFormatter={(value: number) => value > 999 ? `${Math.round(value / 1000)}k` : String(value)} /><Tooltip formatter={(value) => money(Number(value), currency)} /><Area type="monotone" dataKey="income" stroke="#38b78b" strokeWidth={2.5} fill="url(#incomeFill)" /><Area type="monotone" dataKey="expenses" stroke="#ec858a" strokeWidth={2.5} fill="url(#expenseFill)" /></AreaChart></ResponsiveContainer></div>
      </section>
      <section className="panel category-panel"><div className="panel-heading"><div><h2>Where it goes</h2><p>Spending by category this month</p></div><Link to="/categories" className="text-link">Details <ArrowUpRight size={14} /></Link></div>
        {categories.length ? <><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categories} dataKey="amount" nameKey="name" innerRadius={63} outerRadius={88} paddingAngle={3} stroke="none">{categories.map((entry, index) => <Cell key={entry.name + index} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => money(Number(value), currency)} /></PieChart></ResponsiveContainer><div className="donut-center"><span>Total spent</span><strong>{money(summary.expenses, currency)}</strong></div></div><div className="category-legend">{categories.slice(0, 4).map((category) => <div className="legend-row" key={category.name}><span><i style={{ backgroundColor: category.color }} />{category.name}</span><strong>{money(category.amount, currency)}</strong></div>)}</div></> : <EmptyState title="No expenses yet" body="Your category breakdown will show up when you add transactions." />}
      </section>
      <section className="panel recent-panel"><div className="panel-heading"><div><h2>Recent transactions</h2><p>Your latest money moves</p></div><Link to="/transactions" className="text-link">See all <ArrowUpRight size={14} /></Link></div>
        {summary.recent.length ? <div className="transaction-list">{summary.recent.map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} currency={currency} />)}</div> : <EmptyState title="A fresh start" body="Add your first transaction to see it here." action={<Link className="button subtle" to="/transactions">Add transaction</Link>} />}
      </section>
      <section className="panel budgets-panel"><div className="panel-heading"><div><h2>Budget check-in</h2><p>A little progress adds up</p></div><Link to="/budgets" className="text-link">All budgets <ArrowUpRight size={14} /></Link></div>
        {budgets.length ? <div className="budget-list">{budgets.slice(0, 3).map((budget) => {
          const spent = Number(budget.spent ?? 0);
          const percent = Math.min(100, Math.round(spent / Number(budget.amount) * 100));
          return <div className="budget-item" key={budget.id}><div className="budget-meta"><span>{budget.category?.name ?? budget.name}</span><strong>{money(spent, budget.currency)} <small>of {money(budget.amount, budget.currency)}</small></strong></div><div className="progress-track"><div className={`progress-value ${percent > 80 ? "warning" : ""}`} style={{ width: `${percent}%` }} /></div><div className="budget-caption">{percent}% used</div></div>;
        })}</div> : <EmptyState title="No budgets yet" body="Set a monthly target to keep spending on track." action={<Link className="button subtle" to="/budgets">Create a budget</Link>} />}
      </section>
    </div>
  </>;
}

function TransactionRow({ transaction, currency }: { transaction: Transaction; currency: string }) {
  const income = transaction.type === "INCOME";
  return <div className="transaction-row"><div className={`transaction-icon ${income ? "income" : ""}`}>{income ? <BriefcaseBusiness size={17} /> : <ShoppingBag size={17} />}</div><div className="transaction-description"><strong>{transaction.description}</strong><span>{transaction.category?.name ?? "Uncategorized"} · {shortDate(transaction.date)}</span></div><strong className={`transaction-amount ${income ? "income" : ""}`}>{income ? "+" : "−"}{money(transaction.baseAmount, currency)}</strong></div>;
}

function TransactionsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const load = () => api.get("/transactions", { params: { page, limit: 10, search: search || undefined, type: type || undefined } }).then(({ data }) => { setTransactions(data.data); setPages(data.meta.pages || 1); }).catch((failure) => setError(errorMessage(failure)));
  useEffect(() => { void load(); }, [page, search, type]);
  useEffect(() => {
    Promise.all([api.get("/categories"), api.get("/accounts")])
      .then(([categoryResponse, accountResponse]) => {
        setCategories(categoryResponse.data.data);
        setAccounts(accountResponse.data.data);
      })
      .catch((failure) => setError(errorMessage(failure)));
  }, []);

  async function remove(id: string) {
    if (!window.confirm("Delete this transaction? This cannot be undone.")) return;
    try { await api.delete(`/transactions/${id}`); notify("Transaction deleted."); void load(); }
    catch (failure) { notify(errorMessage(failure), "error"); }
  }
  return <>
    <PageTitle eyebrow="YOUR ACTIVITY" title="Transactions" description="Every rupee, accounted for." action={<button className="button primary" onClick={() => { setEditing(null); setAdding(true); }}><Plus size={16} /> Add transaction</button>} />
    <section className="panel table-panel">
      <div className="table-toolbar"><div className="searchbox"><Search size={16} /><input placeholder="Search transactions..." value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></div><select className="filter-select" value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}><option value="">All types</option><option value="INCOME">Income</option><option value="EXPENSE">Expenses</option></select></div>
      {error ? <ErrorState message={error} /> : <div className="table-scroll"><table><thead><tr><th>TRANSACTION</th><th>CATEGORY</th><th>DATE</th><th>AMOUNT</th><th /></tr></thead><tbody>
        {transactions.map((transaction) => <tr key={transaction.id}><td><div className="table-transaction"><span className={`transaction-icon small ${transaction.type === "INCOME" ? "income" : ""}`}>{transaction.type === "INCOME" ? <ArrowDownLeft size={15} /> : <ShoppingBag size={15} />}</span><span><strong>{transaction.description}</strong><small>{transaction.merchant ?? transaction.originalCurrency}</small></span></div></td><td><span className="category-pill">{transaction.category?.name ?? "Uncategorized"}</span></td><td>{shortDate(transaction.date)}</td><td className={transaction.type === "INCOME" ? "amount-income" : "amount-expense"}>{transaction.type === "INCOME" ? "+" : "−"}{money(transaction.amount, transaction.originalCurrency || user?.baseCurrency)}</td><td><div className="row-actions"><button title="Edit transaction" className="icon-button" onClick={() => { setEditing(transaction); setAdding(true); }}><Settings size={15} /></button><button title="Delete transaction" className="icon-button danger-hover" onClick={() => void remove(transaction.id)}><Trash2 size={15} /></button></div></td></tr>)}
        {!transactions.length && <tr><td colSpan={5}><EmptyState title="No transactions found" body={search || type ? "Try changing your search or filters." : "Your activity will appear here once you add a transaction."} /></td></tr>}
      </tbody></table></div>}
      <div className="pagination"><span>Page {page} of {pages}</span><div><button className="button subtle small-button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className="button subtle small-button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
    </section>
    {adding && <TransactionModal categories={categories} accounts={accounts} transaction={editing} currency={user?.baseCurrency ?? "INR"} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void load(); }} />}
  </>;
}

const transactionSchema = z.object({
  type: z.enum(["EXPENSE", "INCOME"]),
  description: z.string().trim().min(1, "Description is required"),
  amount: z.coerce.number().positive("Enter an amount above zero"),
  date: z.string().min(1, "Choose a date"),
  categoryId: z.string().optional(),
  accountId: z.string().optional(),
  originalCurrency: z.string().regex(/^[A-Z]{3}$/),
});

function TransactionModal({ categories, accounts, transaction, currency, onClose, onSaved }: { categories: Category[]; accounts: Account[]; transaction: Transaction | null; currency: string; onClose: () => void; onSaved: () => void }) {
  const { notify } = useToast();
  const defaults = {
    type: transaction?.type ?? "EXPENSE" as const,
    description: transaction?.description ?? "",
    amount: transaction ? Number(transaction.amount) : 0,
    date: transaction?.date.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    categoryId: transaction?.categoryId ?? "",
    accountId: transaction?.accountId ?? "",
    originalCurrency: transaction?.originalCurrency ?? currency,
  };
  const form = useForm({ resolver: zodResolver(transactionSchema), defaultValues: defaults });
  const kind = form.watch("type");
  const submit = form.handleSubmit(async (values) => {
    try {
      const payload = { ...values, categoryId: values.categoryId || null, accountId: values.accountId || null };
      if (transaction) await api.patch(`/transactions/${transaction.id}`, payload);
      else await api.post("/transactions", payload);
      notify(transaction ? "Transaction updated." : "Transaction added.");
      onSaved();
    } catch (error) { notify(errorMessage(error), "error"); }
  });
  return <Modal title={transaction ? "Edit transaction" : "New transaction"} onClose={onClose}><form className="form-stack" onSubmit={submit}>
    <div className="segmented"><button type="button" className={kind === "EXPENSE" ? "selected expense" : ""} onClick={() => form.setValue("type", "EXPENSE")}>Expense</button><button type="button" className={kind === "INCOME" ? "selected income" : ""} onClick={() => form.setValue("type", "INCOME")}>Income</button></div>
    <Field label="Description" error={form.formState.errors.description?.message}><input {...form.register("description")} placeholder="e.g. Grocery shopping" /></Field>
    <div className="form-grid"><Field label="Amount" error={form.formState.errors.amount?.message}><input type="number" step="0.01" min="0.01" {...form.register("amount")} placeholder="0.00" /></Field><Field label="Currency" error={form.formState.errors.originalCurrency?.message}><input maxLength={3} {...form.register("originalCurrency")} onChange={(event) => form.setValue("originalCurrency", event.target.value.toUpperCase())} /></Field></div>
    <div className="form-grid"><Field label="Date" error={form.formState.errors.date?.message}><input type="date" {...form.register("date")} /></Field><Field label="Category"><select {...form.register("categoryId")}><option value="">Suggest for me</option>{categories.filter((category) => category.type === kind).map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></Field></div>
    <Field label="Account"><select {...form.register("accountId")}><option value="">No account</option>{accounts.map((account) => <option value={account.id} key={account.id}>{account.name} ({account.type})</option>)}</select></Field>
    {form.formState.errors.root && <div className="field-error">{form.formState.errors.root.message}</div>}
    <div className="modal-actions"><button type="button" className="button subtle" onClick={onClose}>Cancel</button><button className="button primary" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Saving..." : "Save transaction"}</button></div>
  </form></Modal>;
}

function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [color, setColor] = useState("#727cf5");
  const [editing, setEditing] = useState<Category | null>(null);
  const { notify } = useToast();
  const load = () => api.get("/categories").then(({ data }) => setCategories(data.data));
  useEffect(() => { void load(); }, []);
  async function create(event: FormEvent) {
    event.preventDefault();
    try { await api.post("/categories", { name, type, color }); setName(""); notify("Category created."); await load(); }
    catch (error) { notify(errorMessage(error), "error"); }
  }
  async function remove(category: Category) {
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    try { await api.delete(`/categories/${category.id}`); notify("Category deleted."); await load(); }
    catch (error) { notify(errorMessage(error), "error"); }
  }
  async function saveCategory(id: string, values: { name: string; color: string }) {
    try { await api.patch(`/categories/${id}`, values); notify("Category updated."); setEditing(null); await load(); }
    catch (error) { notify(errorMessage(error), "error"); }
  }
  const expense = categories.filter((category) => category.type === "EXPENSE");
  const income = categories.filter((category) => category.type === "INCOME");
  return <>
    <PageTitle eyebrow="MAKE IT YOURS" title="Categories" description="Give your spending a little more context." />
    <div className="management-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Your categories</h2><p>Categories are private to your account.</p></div></div>
        <CategoryGroup title="Expenses" categories={expense} onDelete={remove} onEdit={setEditing} /><CategoryGroup title="Income" categories={income} onDelete={remove} onEdit={setEditing} />
      </section>
      <section className="panel create-panel"><div className="panel-heading"><div><h2>Add a category</h2><p>Keep your finances organized.</p></div></div>
        <form className="form-stack" onSubmit={create}><Field label="Category name"><input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Travel" maxLength={60} /></Field><Field label="Type"><select value={type} onChange={(event) => setType(event.target.value as "EXPENSE" | "INCOME")}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></select></Field><Field label="Color"><div className="color-field"><input type="color" value={color} onChange={(event) => setColor(event.target.value)} /><span>{color}</span></div></Field><button className="button primary"><Plus size={16} /> Create category</button></form>
      </section>
    </div>
    {editing && <CategoryModal category={editing} onClose={() => setEditing(null)} onSave={(values) => void saveCategory(editing.id, values)} />}
  </>;
}

function CategoryGroup({ title, categories, onDelete, onEdit }: { title: string; categories: Category[]; onDelete: (category: Category) => void; onEdit: (category: Category) => void }) {
  return <div className="category-group"><h3>{title}<span>{categories.length}</span></h3>{categories.length ? categories.map((category) => <div className="category-manage-row" key={category.id}><span className="category-color" style={{ background: category.color }} /><strong>{category.name}</strong><button className="icon-button" title={`Edit ${category.name}`} onClick={() => onEdit(category)}><Settings size={15} /></button><button className="icon-button danger-hover" title={`Delete ${category.name}`} onClick={() => onDelete(category)}><Trash2 size={15} /></button></div>) : <p className="empty-inline">No {title.toLowerCase()} categories yet.</p>}</div>;
}

const categoryEditSchema = z.object({ name: z.string().trim().min(1).max(60), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) });

function CategoryModal({ category, onClose, onSave }: { category: Category; onClose: () => void; onSave: (values: z.infer<typeof categoryEditSchema>) => void }) {
  const form = useForm({ resolver: zodResolver(categoryEditSchema), defaultValues: { name: category.name, color: category.color } });
  return <Modal title="Edit category" onClose={onClose}><form className="form-stack" onSubmit={form.handleSubmit(onSave)}>
    <Field label="Category name" error={form.formState.errors.name?.message}><input {...form.register("name")} /></Field>
    <Field label="Color" error={form.formState.errors.color?.message}><div className="color-field"><input type="color" {...form.register("color")} /><span>{form.watch("color")}</span></div></Field>
    <div className="modal-actions"><button type="button" className="button subtle" onClick={onClose}>Cancel</button><button className="button primary">Save changes</button></div>
  </form></Modal>;
}

function BudgetsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<Budget | null>(null);
  const load = () => api.get("/budgets").then(({ data }) => setBudgets(data.data));
  useEffect(() => { void load(); api.get("/categories?type=EXPENSE").then(({ data }) => setCategories(data.data)); }, []);

  async function remove(budget: Budget) {
    if (!window.confirm(`Delete budget "${budget.name}"?`)) return;
    try { await api.delete(`/budgets/${budget.id}`); notify("Budget deleted."); await load(); }
    catch (error) { notify(errorMessage(error), "error"); }
  }
  return <>
    <PageTitle eyebrow="PLAN AHEAD" title="Budgets" description="Set a thoughtful limit and keep your goals close." action={<button className="button primary" onClick={() => setEditing({ id: "", name: "", amount: "0", currency: user?.baseCurrency ?? "INR", categoryId: null, category: null, startDate: new Date().toISOString(), spent: 0 })}><Plus size={16} /> New budget</button>} />
    {!budgets.length ? <section className="panel empty-large"><div className="empty-illustration"><CircleDollarSign size={27} /></div><h2>Start with a spending goal</h2><p>Budgets help you stay intentional, one category at a time.</p><button className="button primary" onClick={() => setEditing({ id: "", name: "", amount: "0", currency: user?.baseCurrency ?? "INR", categoryId: null, category: null, startDate: new Date().toISOString(), spent: 0 })}><Plus size={16} /> Create your first budget</button></section> :
      <div className="budgets-grid">{budgets.map((budget) => {
        const spent = Number(budget.spent ?? 0);
        const progress = Math.min(100, Math.round(spent / Number(budget.amount) * 100));
        return <article className="panel budget-card" key={budget.id}><div className="budget-card-top"><div className="budget-symbol" style={{ background: budget.category?.color ?? "#eef0ff", color: budget.category?.color ?? "#6267d9" }}><CircleDollarSign size={19} /></div><div className="row-actions"><button className="icon-button" aria-label="Edit budget" onClick={() => setEditing(budget)}><Settings size={15} /></button><button className="icon-button danger-hover" aria-label="Delete budget" onClick={() => void remove(budget)}><Trash2 size={15} /></button></div></div><div className="budget-category">{budget.category?.name ?? "General"} · {budget.name}</div><div className="budget-amount">{money(budget.amount, budget.currency)}<span> / {budget.currency}</span></div><div className="progress-track thick"><div className={`progress-value ${progress > 80 ? "warning" : ""}`} style={{ width: `${progress}%` }} /></div><div className="budget-card-foot"><span>{money(spent, budget.currency)} spent</span><strong className={progress > 80 ? "warning-text" : ""}>{progress}%</strong></div><div className="budget-date">Started {shortDate(budget.startDate)}</div></article>;
      })}</div>}
    {editing && <BudgetModal budget={editing.id ? editing : null} categories={categories} currency={user?.baseCurrency ?? "INR"} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
  </>;
}

const budgetSchema = z.object({
  name: z.string().trim().min(1, "Give your budget a name"),
  amount: z.coerce.number().positive("Enter an amount above zero"),
  categoryId: z.string().optional(),
  startDate: z.string().min(1),
});

function BudgetModal({ budget, categories, currency, onClose, onSaved }: { budget: Budget | null; categories: Category[]; currency: string; onClose: () => void; onSaved: () => void }) {
  const { notify } = useToast();
  const form = useForm({ resolver: zodResolver(budgetSchema), defaultValues: { name: budget?.name ?? "", amount: budget ? Number(budget.amount) : 0, categoryId: budget?.categoryId ?? "", startDate: budget?.startDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10) } });
  const submit = form.handleSubmit(async (values) => {
    try {
      const payload = { ...values, categoryId: values.categoryId || null, currency, period: "MONTHLY" };
      if (budget) await api.patch(`/budgets/${budget.id}`, payload);
      else await api.post("/budgets", payload);
      notify(budget ? "Budget updated." : "Budget created.");
      onSaved();
    } catch (error) { notify(errorMessage(error), "error"); }
  });
  return <Modal title={budget ? "Edit budget" : "Create a budget"} onClose={onClose}><form className="form-stack" onSubmit={submit}>
    <Field label="Budget name" error={form.formState.errors.name?.message}><input placeholder="e.g. Monthly dining" {...form.register("name")} /></Field>
    <Field label={`Monthly limit (${currency})`} error={form.formState.errors.amount?.message}><input type="number" step="0.01" min="0.01" {...form.register("amount")} /></Field>
    <Field label="Category"><select {...form.register("categoryId")}><option value="">All expenses</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
    <Field label="Start date"><input type="date" {...form.register("startDate")} /></Field>
    <div className="modal-actions"><button type="button" className="button subtle" onClick={onClose}>Cancel</button><button className="button primary" disabled={form.formState.isSubmitting}>{budget ? "Save changes" : "Create budget"}</button></div>
  </form></Modal>;
}

function AccountsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [editing, setEditing] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<Account["type"]>("BANK");
  const [openingBalance, setOpeningBalance] = useState("0");
  const load = () => api.get("/accounts").then(({ data }) => setAccounts(data.data)).catch((error) => notify(errorMessage(error), "error"));

  useEffect(() => { void load(); }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post("/accounts", { name, type, openingBalance: Number(openingBalance) });
      setName("");
      setOpeningBalance("0");
      notify("Account created.");
      await load();
    } catch (error) {
      notify(errorMessage(error), "error");
    }
  }

  async function remove(account: Account) {
    if (!window.confirm(`Delete "${account.name}"?`)) return;
    try { await api.delete(`/accounts/${account.id}`); notify("Account deleted."); await load(); }
    catch (error) { notify(errorMessage(error), "error"); }
  }

  async function saveAccount() {
    if (!editing) return;
    try {
      await api.patch(`/accounts/${editing.id}`, { name: editing.name, type: editing.type, openingBalance: Number(editing.openingBalance) });
      notify("Account updated.");
      setEditing(null);
      await load();
    } catch (error) { notify(errorMessage(error), "error"); }
  }

  return <>
    <PageTitle eyebrow="YOUR MONEY" title="Accounts" description="Track cash and bank balances in one place." />
    <div className="management-grid">
      <section className="panel">
        <div className="panel-heading"><div><h2>Accounts</h2><p>{accounts.length} account{accounts.length === 1 ? "" : "s"} in {user?.baseCurrency ?? "INR"}</p></div></div>
        {accounts.length ? accounts.map((account) => <div className="category-manage-row" key={account.id}>
          <span className="category-color" style={{ background: "#dfe8ff" }}><Landmark size={14} /></span>
          <strong>{account.name}</strong><span className="category-pill">{account.type}</span>
          <strong>{money(account.openingBalance, account.currency)}</strong>
          <button className="icon-button" aria-label={`Edit ${account.name}`} onClick={() => setEditing(account)}><Settings size={15} /></button>
          <button className="icon-button danger-hover" aria-label={`Delete ${account.name}`} onClick={() => void remove(account)}><Trash2 size={15} /></button>
        </div>) : <EmptyState title="No accounts yet" body="Add a cash or bank account to get started." />}
      </section>
      <section className="panel create-panel">
        <div className="panel-heading"><div><h2>Add an account</h2><p>Choose the account type that fits.</p></div></div>
        <form className="form-stack" onSubmit={create}>
          <Field label="Account name"><input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. HDFC Savings" /></Field>
          <Field label="Account type"><select value={type} onChange={(event) => setType(event.target.value as Account["type"])}><option value="CASH">Cash</option><option value="BANK">Bank</option><option value="CREDIT">Credit</option><option value="INVESTMENT">Investment</option><option value="OTHER">Other</option></select></Field>
          <Field label={`Opening balance (${user?.baseCurrency ?? "INR"})`}><input type="number" step="0.01" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} /></Field>
          <button className="button primary"><Plus size={16} /> Create account</button>
        </form>
      </section>
    </div>
    {editing && <Modal title="Edit account" onClose={() => setEditing(null)}>
      <div className="form-stack">
        <Field label="Account name"><input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></Field>
        <Field label="Account type"><select value={editing.type} onChange={(event) => setEditing({ ...editing, type: event.target.value as Account["type"] })}><option value="CASH">Cash</option><option value="BANK">Bank</option><option value="CREDIT">Credit</option><option value="INVESTMENT">Investment</option><option value="OTHER">Other</option></select></Field>
        <Field label="Opening balance"><input type="number" step="0.01" value={editing.openingBalance} onChange={(event) => setEditing({ ...editing, openingBalance: event.target.value })} /></Field>
        <div className="modal-actions"><button className="button subtle" onClick={() => setEditing(null)}>Cancel</button><button className="button primary" onClick={() => void saveAccount()}>Save changes</button></div>
      </div>
    </Modal>}
  </>;
}

function RecurringPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("0");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [frequency, setFrequency] = useState<RecurringRule["frequency"]>("MONTHLY");
  const [categoryId, setCategoryId] = useState("");

  const load = () => Promise.all([api.get("/recurring"), api.get("/categories")]).then(([ruleResponse, categoryResponse]) => {
    setRules(ruleResponse.data.data);
    setCategories(categoryResponse.data.data);
  }).catch((error) => notify(errorMessage(error), "error"));

  useEffect(() => { void load(); }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post("/recurring", { description, amount: Number(amount), type, frequency, categoryId: categoryId || null, nextRunAt: new Date().toISOString(), active: true, currency: user?.baseCurrency ?? "INR" });
      setDescription("");
      setAmount("0");
      notify("Recurring schedule created.");
      await load();
    } catch (error) { notify(errorMessage(error), "error"); }
  }

  async function remove(rule: RecurringRule) {
    if (!window.confirm(`Delete "${rule.description}"?`)) return;
    try { await api.delete(`/recurring/${rule.id}`); notify("Recurring schedule deleted."); await load(); }
    catch (error) { notify(errorMessage(error), "error"); }
  }

  return <>
    <PageTitle eyebrow="AUTOMATE" title="Recurring" description="Keep regular income and expenses organized." />
    <div className="management-grid">
      <section className="panel">
        <div className="panel-heading"><div><h2>Your schedules</h2><p>Rules that repeat on a schedule.</p></div></div>
        {rules.length ? rules.map((rule) => <div className="category-manage-row" key={rule.id}>
          <span className="category-color" style={{ background: rule.category?.color ?? "#dfe8ff" }}><Repeat2 size={14} /></span>
          <strong>{rule.description}</strong><span className="category-pill">{rule.frequency}</span>
          <strong>{money(rule.amount, rule.currency)}</strong>
          <button className="icon-button" aria-label={`Delete ${rule.description}`} onClick={() => void remove(rule)}><Trash2 size={15} /></button>
        </div>) : <EmptyState title="No recurring schedules" body="Add rent, salary, subscriptions, or another repeat transaction." />}
      </section>
      <section className="panel create-panel">
        <div className="panel-heading"><div><h2>Add a schedule</h2><p>Set the next expected transaction.</p></div></div>
        <form className="form-stack" onSubmit={create}>
          <Field label="Description"><input required maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. House rent" /></Field>
          <div className="form-grid"><Field label={`Amount (${user?.baseCurrency ?? "INR"})`}><input type="number" step="0.01" min="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field><Field label="Frequency"><select value={frequency} onChange={(event) => setFrequency(event.target.value as RecurringRule["frequency"])}><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option></select></Field></div>
          <Field label="Type"><select value={type} onChange={(event) => setType(event.target.value as "EXPENSE" | "INCOME")}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></select></Field>
          <Field label="Category"><select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Uncategorized</option>{categories.filter((category) => category.type === type).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
          <button className="button primary"><Plus size={16} /> Create schedule</button>
        </form>
      </section>
    </div>
  </>;
}

function ImportPage() {
  const { notify } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: Array<{ row: number; message: string }> } | null>(null);
  const [error, setError] = useState("");
  async function uploadFile() {
    if (!file) { setError("Choose a CSV file first."); return; }
    const formData = new FormData();
    formData.append("file", file);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await api.post("/import/csv", formData, { headers: { "Content-Type": "multipart/form-data" } });
      setResult(response.data.data);
      notify(`${response.data.data.imported} transactions imported.`);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <>
    <PageTitle eyebrow="BRING IT TOGETHER" title="Import transactions" description="Bring your bank activity into one clear picture." />
    <div className="import-layout">
      <section className="panel import-panel"><div className="import-icon"><FileUp size={23} /></div><h2>Upload a CSV file</h2><p>Choose your bank statement export. We’ll take care of the busywork.</p>
        <label className={`drop-zone ${file ? "has-file" : ""}`}><input type="file" accept=".csv,text/csv" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(""); setResult(null); }} /><span className="upload-symbol">{file ? <Check size={23} /> : <FileUp size={23} />}</span><strong>{file ? file.name : "Drop your file here, or browse"}</strong><span>{file ? `${(file.size / 1024).toFixed(1)} KB · CSV` : "CSV format · up to 2 MB"}</span></label>
        {error && <div className="inline-error">{error}</div>}
        <button className="button primary wide" onClick={() => void uploadFile()} disabled={!file || busy}>{busy ? "Importing..." : "Import transactions"} <ArrowUpRight size={16} /></button>
        {result && <div className="import-result"><strong><Check size={16} /> Import complete</strong><p>{result.imported} added · {result.skipped} duplicates skipped · {result.errors.length} rows need attention</p>{result.errors.length > 0 && <div className="import-errors">{result.errors.map((item) => <div key={item.row}>Row {item.row}: {item.message}</div>)}</div>}</div>}
      </section>
      <aside className="panel import-guide"><h2>Before you upload</h2><p>Your CSV should include these column headers:</p><div className="csv-headers"><code>date</code><code>description</code><code>amount</code><code>currency</code></div><div className="guide-line"><span>01</span><p><strong>Date</strong> in a format such as 2025-03-15</p></div><div className="guide-line"><span>02</span><p><strong>Amount</strong> uses negative values for expenses and positive values for income</p></div><div className="guide-line"><span>03</span><p><strong>Currency</strong> uses a 3-letter code (for example INR)</p></div><div className="privacy-note"><Check size={16} /><span>Duplicate transactions are detected and skipped automatically.</span></div></aside>
    </div>
  </>;
}

function Field({ label, error, children }: PropsWithChildren<{ label: string; error?: string }>) {
  return <label className="field"><span>{label}</span>{children}{error && <small className="field-error">{error}</small>}</label>;
}

function Modal({ title, onClose, children }: PropsWithChildren<{ title: string; onClose: () => void }>) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal"><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div>{children}</section></div>;
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-illustration"><Wallet size={22} /></div><strong>{title}</strong><p>{body}</p>{action}</div>;
}

function LoadingState() {
  return <div className="loading-state"><span className="spinner" /> Loading your finances...</div>;
}

function ErrorState({ message }: { message: string }) {
  return <div className="error-state"><strong>We couldn’t load this right now</strong><p>{message}</p><button className="button subtle" onClick={() => window.location.reload()}>Try again</button></div>;
}
