export default function SettingsPage() {
  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-foreground/60 text-sm">App preferences</p>
      </div>

      <div className="bg-card border-2 border-border rounded-3xl p-6">
        <h2 className="font-medium mb-4">About Sway</h2>
        <div className="space-y-2 text-sm text-foreground/60">
          <p>Version 1.0.0</p>
          <p>Juice stand management for Sway at La Brisa Bali</p>
        </div>
      </div>
    </div>
  )
}
