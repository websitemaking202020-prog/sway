'use client'

import { useAuth } from '@/lib/contexts/auth-context'
import {
  User,
  LogOut,
  ShoppingCart,
  Package as PackageIcon,
  Calendar,
  History,
  Settings,
  DollarSign,
  Download,
  ChevronRight
} from 'lucide-react'
import Link from 'next/link'

export default function MorePage() {
  const { user, signOut } = useAuth()

  const menuSections = [
    {
      title: 'Operations',
      items: [
        { href: '/day/manage', icon: Calendar, label: 'Open/Close Day', description: 'Manage selling days' },
        { href: '/purchases', icon: ShoppingCart, label: 'Purchases', description: 'Record purchases & expenses' },
        { href: '/products', icon: PackageIcon, label: 'Products', description: 'Manage drinks & recipes' },
      ],
    },
    {
      title: 'Reports',
      items: [
        { href: '/history', icon: History, label: 'History', description: 'View all transactions' },
        { href: '/performance', icon: DollarSign, label: 'Performance', description: 'Weekly analysis' },
        { href: '/export', icon: Download, label: 'Export to Excel', description: 'Download or copy a table' },
      ],
    },
    {
      title: 'Account',
      items: [
        { href: '/settings', icon: Settings, label: 'Settings', description: 'App preferences' },
      ],
    },
  ]

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2">
        <h1 className="text-2xl font-semibold mb-1">More</h1>
        <p className="text-foreground/60 text-sm">{user?.email}</p>
      </div>

      {menuSections.map((section) => (
        <div key={section.title}>
          <h2 className="text-sm font-medium text-foreground/60 mb-3 px-2">
            {section.title}
          </h2>
          <div className="space-y-2">
            {section.items.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between bg-card border-2 border-border rounded-3xl p-4 active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-2xl bg-muted flex items-center justify-center">
                      <Icon size={20} className="text-foreground" />
                    </div>
                    <div>
                      <div className="font-medium">{item.label}</div>
                      <div className="text-sm text-foreground/60">{item.description}</div>
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-foreground/40" />
                </Link>
              )
            })}
          </div>
        </div>
      ))}

      {/* Sign Out */}
      <button
        onClick={signOut}
        className="w-full flex items-center justify-center gap-3 bg-card border-2 border-border rounded-3xl p-4 text-red-600 font-medium active:scale-[0.98] transition-transform"
      >
        <LogOut size={20} />
        Sign Out
      </button>
    </div>
  )
}
