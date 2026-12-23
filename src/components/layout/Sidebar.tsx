"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, 
  Users, 
  Receipt, 
  PlusCircle, 
  CreditCard, 
  Undo2, 
  Banknote, 
  BarChart3, 
  FileSpreadsheet, 
  Settings,
  X,
  ShieldCheck,
  LogOut,
  Truck,
  Package,
  Calculator,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  Award,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  UserPlus,
  ArrowLeftRight,
  Contact2,
  BadgePercent
} from "lucide-react";
import { getBusinessProfile, getReturns, getStoredUserRole } from "@/lib/storage";
import { UserRole, AuthUser, BusinessProfile } from "@/lib/types";
import { getClientSession, signOutUser } from "@/lib/auth";
import { useState, useEffect } from "react";

const DEFAULT_PROFILE: BusinessProfile = {
  name: "THE PRAMOD MAHARAJ ENTERPRISES",
  shortName: "TPM",
  tagline: "Enterprises ERP System",
  gstin: "",
  phone: "",
  email: "",
  address: "",
};

export default function Sidebar() {
  const pathname = usePathname();
  const [unverifiedCount, setUnverifiedCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [role, setRole] = useState<UserRole>("owner");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(DEFAULT_PROFILE);

  useEffect(() => {
    const updateCounts = () => {
      const returns = getReturns();
      setUnverifiedCount(returns.filter(r => r.status === "pending_review").length);
      setRole(getStoredUserRole());
      setBusinessProfile(getBusinessProfile());
      const session = getClientSession();
      if (session?.user) {
        setCurrentUser(session.user);
        if (session.user.role) setRole(session.user.role);
      }
    };
    updateCounts();
    window.addEventListener("tpm_data_updated", updateCounts);
    window.addEventListener("storage", updateCounts);
    return () => {
      window.removeEventListener("tpm_data_updated", updateCounts);
      window.removeEventListener("storage", updateCounts);
    };
  }, []);

  const handleLogout = async () => {
    if (confirm("Are you sure you want to sign out of TPM ERP?")) {
      await signOutUser();
      window.location.href = "/login";
    }
  };

  // Listen for mobile menu toggle event from Header
  useEffect(() => {
    const handleToggle = () => setMobileOpen(prev => !prev);
    const handleClose = () => setMobileOpen(false);
    window.addEventListener("tpm_toggle_mobile_menu", handleToggle);
    window.addEventListener("tpm_close_mobile_menu", handleClose);
    return () => {
      window.removeEventListener("tpm_toggle_mobile_menu", handleToggle);
      window.removeEventListener("tpm_close_mobile_menu", handleClose);
    };
  }, []);

  // Close drawer automatically on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Prevent background scrolling while mobile drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  interface NavItem {
    href: string;
    label: string;
    icon: any;
    highlight?: boolean;
    badge?: string;
  }

  interface NavSection {
    title: string;
    items: NavItem[];
  }

  const collapsibleSections: NavSection[] = [
    {
      title: "Estimate",
      items: [
        { href: "/estimate", label: "House Cost Estimate", icon: Calculator, highlight: true },
      ],
    },
    {
      title: "Sales & Billing",
      items: [
        { href: "/sales/new", label: "Create Bill", icon: PlusCircle, highlight: true },
        { href: "/sales", label: "Sales & Invoices", icon: Receipt },
        { href: "/customers", label: "Customers & Ledger", icon: Users },
        { href: "/sales-summary", label: "Customer Record", icon: Award },
        { href: "/payments", label: "Payments Received", icon: CreditCard },
        { 
          href: "/returns", 
          label: "Sales Returns", 
          icon: Undo2, 
          badge: unverifiedCount > 0 ? `${unverifiedCount}` : undefined 
        },
      ],
    },
    {
      title: "Purchases & Stock",
      items: [
        { href: "/purchases/new", label: "Record Purchase", icon: PlusCircle, highlight: true },
        { href: "/purchases", label: "Purchases & Bills", icon: Receipt },
        { href: "/suppliers", label: "Suppliers & Ledger", icon: Users },
        { href: "/purchase-summary", label: "Supplier Record", icon: Award },
        { href: "/supplier-payments", label: "Payments Made", icon: CreditCard },
        { href: "/purchase-returns", label: "Purchase Returns", icon: Undo2 },
        { href: "/inventory", label: "Stock & Inventory", icon: Package },
      ],
    },
    {
      title: "Finance & Admin",
      items: [
        { href: "/cash-flow", label: "Cash Outflows", icon: Banknote },
        { href: "/reports", label: "Financial Reports", icon: BarChart3 },
        { href: "/import", label: "Excel Migration", icon: FileSpreadsheet, badge: "Admin" },
        ...(role === "owner" || role === "admin"
          ? [{ href: "/admin", label: "Website Admin Panel", icon: Building2, badge: "Owner" }]
          : []),
        { href: "/information", label: "Company Information", icon: Building2 },
        { href: "/settings", label: "Settings & Audit", icon: Settings },
      ],
    },
  ];

  const isNavItemActive = (href: string): boolean => {
    if (!pathname) return false;
    if (href === "/dashboard") return pathname === "/dashboard";
    if (href === "/customers") {
      return pathname === "/customers" || (pathname.startsWith("/customers/") && !pathname.startsWith("/customers/new"));
    }
    if (href === "/sales") {
      return pathname === "/sales" || (pathname.startsWith("/sales/") && !pathname.startsWith("/sales/new"));
    }
    if (href === "/purchases") {
      return pathname === "/purchases" || (pathname.startsWith("/purchases/") && !pathname.startsWith("/purchases/new"));
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const findActiveSectionTitle = (): string | null => {
    const match = collapsibleSections.find((sec) => sec.items.some((item) => isNavItemActive(item.href)));
    return match ? match.title : null;
  };

  const [openSection, setOpenSection] = useState<string | null>(() => findActiveSectionTitle());

  // Automatically expand the active module's parent section when navigating
  useEffect(() => {
    const activeSec = findActiveSectionTitle();
    setOpenSection(activeSec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const toggleSection = (title: string) => {
    setOpenSection((prev) => (prev === title ? null : title));
  };

  const renderNavigation = (isCollapsedRail: boolean, closeMobileOnNav: boolean) => {
    const isDashActive = isNavItemActive("/dashboard");
    const isDailyRecordsActive = isNavItemActive("/daily-records");
    const isPaymentGatewayActive = isNavItemActive("/payment-gateway");
    const isDiscountsActive = isNavItemActive("/discounts");
    const isRegisterCustomerActive = isNavItemActive("/customers/new");
    const isInfluencersActive = isNavItemActive("/influencers");
    return (
      <nav className={`flex-1 py-2.5 space-y-2 overflow-y-auto ${isCollapsedRail ? "px-2" : "px-3"}`}>
        {/* OVERVIEW — Always directly accessible */}
        <div className="space-y-0.5">
          {!isCollapsedRail && (
            <div className="px-2.5 pb-1 text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
              Overview
            </div>
          )}
          <Link
            href="/dashboard"
            title="Dashboard"
            onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
            className={`flex items-center ${
              isCollapsedRail ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"
            } rounded-lg text-xs font-medium transition-colors ${
              isDashActive
                ? "bg-blue-600 text-white shadow-sm font-semibold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <LayoutDashboard className={`w-4 h-4 shrink-0 ${isDashActive ? "text-white" : "text-slate-400"}`} />
              {!isCollapsedRail && <span className="truncate">Dashboard</span>}
            </div>
          </Link>
          <Link
            href="/daily-records"
            title="Daily Records"
            onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
            data-testid="nav-daily-records"
            className={`flex items-center ${
              isCollapsedRail ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"
            } rounded-lg text-xs font-medium transition-colors ${
              isDailyRecordsActive
                ? "bg-blue-600 text-white shadow-sm font-semibold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarDays className={`w-4 h-4 shrink-0 ${isDailyRecordsActive ? "text-white" : "text-slate-400"}`} />
              {!isCollapsedRail && <span className="truncate">Daily Records</span>}
            </div>
          </Link>
          <Link
            href="/payment-gateway"
            title="Payment Gateway"
            onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
            data-testid="nav-payment-gateway"
            className={`flex items-center ${
              isCollapsedRail ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"
            } rounded-lg text-xs font-medium transition-colors ${
              isPaymentGatewayActive
                ? "bg-blue-600 text-white shadow-sm font-semibold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ArrowLeftRight className={`w-4 h-4 shrink-0 ${isPaymentGatewayActive ? "text-white" : "text-slate-400"}`} />
              {!isCollapsedRail && <span className="truncate">Payment Gateway</span>}
            </div>
          </Link>
          <Link
            href="/discounts"
            title="Customer Discounts"
            onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
            data-testid="nav-customer-discounts"
            className={`flex items-center ${
              isCollapsedRail ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"
            } rounded-lg text-xs font-medium transition-colors ${
              isDiscountsActive
                ? "bg-blue-600 text-white shadow-sm font-semibold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <BadgePercent className={`w-4 h-4 shrink-0 ${isDiscountsActive ? "text-white" : "text-slate-400"}`} />
              {!isCollapsedRail && <span className="truncate">Discounts</span>}
            </div>
          </Link>
          <Link
            href="/customers/new"
            title="Register New Customer"
            onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
            data-testid="nav-register-customer"
            className={`flex items-center ${
              isCollapsedRail ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"
            } rounded-lg text-xs font-medium transition-colors ${
              isRegisterCustomerActive
                ? "bg-blue-600 text-white shadow-sm font-semibold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <UserPlus className={`w-4 h-4 shrink-0 ${isRegisterCustomerActive ? "text-white" : "text-slate-400"}`} />
              {!isCollapsedRail && <span className="truncate">Register New Customer</span>}
            </div>
          </Link>
          <Link
            href="/influencers"
            title="Register Influencer"
            onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
            data-testid="nav-register-influencer"
            className={`flex items-center ${
              isCollapsedRail ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"
            } rounded-lg text-xs font-medium transition-colors ${
              isInfluencersActive
                ? "bg-blue-600 text-white shadow-sm font-semibold"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Contact2 className={`w-4 h-4 shrink-0 ${isInfluencersActive ? "text-white" : "text-slate-400"}`} />
              {!isCollapsedRail && <span className="truncate">Register Influencer</span>}
            </div>
          </Link>
        </div>

        {/* COLLAPSIBLE ACCORDION SECTIONS */}
        {collapsibleSections.map((section) => {
          const sectionHasActive = section.items.some((it) => isNavItemActive(it.href));
          const isExpanded = openSection === section.title;
          const pendingAlertCount =
            section.title === "Sales & Billing" && unverifiedCount > 0 ? unverifiedCount : 0;

          if (isCollapsedRail) {
            return (
              <div key={section.title} className="pt-2 border-t border-slate-800/80 space-y-0.5">
                {section.items.map((link) => {
                  const isActive = isNavItemActive(link.href);
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      title={link.label}
                      className={`flex items-center justify-center px-0 py-2.5 rounded-lg text-xs font-medium transition-colors relative ${
                        isActive
                          ? "bg-blue-600 text-white shadow-sm font-semibold"
                          : link.highlight
                          ? "text-blue-300 hover:bg-slate-800 hover:text-white"
                          : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : link.highlight ? "text-blue-400" : "text-slate-400"}`} />
                      {link.badge && link.badge !== "Admin" && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 absolute top-1.5 right-1.5" />
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          }

          return (
            <div key={section.title} className="pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => toggleSection(section.title)}
                aria-expanded={isExpanded}
                data-testid={`nav-section-${section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[10px] font-extrabold tracking-wider uppercase transition-colors ${
                  isExpanded || sectionHasActive
                    ? "text-slate-100 bg-slate-800/50"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate">{section.title}</span>
                  {!isExpanded && pendingAlertCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-500 text-slate-900">
                      {pendingAlertCount}
                    </span>
                  )}
                </div>
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-300 shrink-0 transition-transform duration-200" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-200" />
                )}
              </button>

              <div
                className={`grid transition-all duration-200 ease-in-out ${
                  isExpanded ? "grid-rows-[1fr] opacity-100 mt-1" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="ml-2.5 pl-2.5 border-l border-slate-700/60 space-y-0.5 py-0.5">
                    {section.items.map((link) => {
                      const isActive = isNavItemActive(link.href);
                      const Icon = link.icon;
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          title={link.label}
                          onClick={closeMobileOnNav ? () => setMobileOpen(false) : undefined}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                            isActive
                              ? "bg-blue-600 text-white shadow-sm font-semibold"
                              : link.highlight
                              ? "text-blue-300 hover:bg-slate-800 hover:text-white"
                              : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? "text-white" : link.highlight ? "text-blue-400" : "text-slate-400"
                              }`}
                            />
                            <span className="truncate">{link.label}</span>
                          </div>
                          {link.badge && (
                            <span
                              className={`px-1.5 py-0.2 text-[10px] rounded-full font-bold shrink-0 ${
                                link.badge === "Admin"
                                  ? "bg-slate-700 text-slate-200"
                                  : "bg-amber-500 text-slate-900"
                              }`}
                            >
                              {link.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>
    );
  };

  return (
    <>
      {/* Desktop Sidebar (1024px and above) */}
      <aside
        className={`hidden lg:flex bg-[#102238] text-white flex-col shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-[#0B1829] shadow-xl no-print transition-all duration-200 ${
          collapsed ? "w-16" : "w-[280px]"
        }`}
      >
        {/* Brand Header + Collapse Toggle */}
        <div
          className={`border-b border-slate-700/60 bg-[#0F1A2A]/80 flex items-center ${
            collapsed ? "flex-col gap-2 py-3 px-2" : "justify-between p-4"
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${collapsed ? "justify-center" : ""}`}>
            <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center font-black text-white shadow-md text-lg tracking-wider shrink-0">
              {businessProfile.shortName || "TPM"}
            </div>
            {!collapsed && (
              <div className="leading-tight min-w-0">
                <h1 className="font-bold text-sm tracking-tight text-white uppercase truncate" title={businessProfile.name}>
                  {businessProfile.name}
                </h1>
                <p className="text-[11px] font-medium text-blue-300 truncate">
                  {businessProfile.tagline || "Enterprises ERP System"}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            title={collapsed ? "Expand Sidebar" : "Collapse Sidebar to 64px Rail"}
            aria-label={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Menu Grouped into Collapsible Modules */}
        {renderNavigation(collapsed, false)}

        {/* Desktop Sidebar User Profile & Logout Footer */}
        <div className={`border-t border-slate-700/60 bg-[#0F1A2A]/80 text-xs space-y-3 ${collapsed ? "p-2.5" : "p-4"}`}>
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <Link
                href="/settings"
                title={currentUser?.fullName || `${role} Account`}
                className="w-9 h-9 rounded-full bg-blue-600/20 text-blue-300 flex items-center justify-center font-bold text-xs border border-blue-500/30 hover:bg-blue-600/30 transition-colors"
              >
                {role === "owner" ? "PM" : role === "manager" ? "MN" : role === "admin" ? "AD" : "OP"}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign Out of TPM ERP"
                className="p-2 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-300 flex items-center justify-center font-bold text-xs border border-blue-500/30 shrink-0">
                    {role === "owner" ? "PM" : role === "manager" ? "MN" : role === "admin" ? "AD" : "OP"}
                  </div>
                  <div className="leading-tight min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {currentUser?.fullName || (role === "owner" ? "Pramod Maharaj" : `${role.toUpperCase()} User`)}
                    </div>
                    <div className="text-[10px] text-slate-400 capitalize flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-blue-400" />
                      <span>{role} Account</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign Out of TPM ERP"
                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800">
                <span>Book: FY 2026-27</span>
                <Link
                  href="/settings"
                  className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                >
                  Settings
                </Link>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Mobile & Tablet Slide-in Drawer (Below 1024px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print" role="dialog" aria-modal="true">
          {/* Dark Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />

          {/* Slide-in Navigation Panel */}
          <div className="relative w-[280px] max-w-[85vw] bg-[#102238] text-white flex flex-col min-h-full shadow-2xl border-r border-[#0B1829] z-10">
            {/* Drawer Brand Header */}
            <div className="p-4 border-b border-slate-700/60 bg-[#0F1A2A]/90 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center font-black text-white shadow-md text-sm tracking-wider shrink-0">
                  {businessProfile.shortName || "TPM"}
                </div>
                <div className="leading-tight min-w-0">
                  <div className="font-bold text-xs tracking-tight text-white uppercase truncate">
                    {businessProfile.name}
                  </div>
                  <div className="text-[10px] font-medium text-blue-300 truncate">
                    {businessProfile.tagline || "Enterprises ERP"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Navigation Links */}
            {renderNavigation(false, true)}

            {/* Drawer User Profile & Account Footer */}
            <div className="p-3.5 border-t border-slate-700/60 bg-[#0F1A2A]/80 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-300 flex items-center justify-center font-bold text-xs border border-blue-500/30 shrink-0">
                    {role === "owner" ? "PM" : role === "manager" ? "MN" : role === "admin" ? "AD" : "OP"}
                  </div>
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-white">
                      {currentUser?.fullName || (role === "owner" ? "Pramod Maharaj" : `${role.toUpperCase()} User`)}
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1 capitalize">
                      <ShieldCheck className="w-3 h-3 text-blue-400" />
                      <span>{role} Account</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-300 border border-rose-500/30 transition-colors flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800">
                <span>Book: FY 2026-27</span>
                <Link
                  href="/settings"
                  onClick={() => setMobileOpen(false)}
                  className="text-blue-400 hover:text-blue-300 font-medium hover:underline"
                >
                  Settings & Profile
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
