# Read-only Windows UI Automation probe for focused chat/command input rectangles.
# Never reads text, window titles, keystrokes, or document contents.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class WinFg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
}
"@
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$editType = [System.Windows.Automation.ControlType]::Edit
$docType = [System.Windows.Automation.ControlType]::Document
$editOrDoc = New-Object System.Windows.Automation.OrCondition(
  (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, $editType)),
  (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, $docType))
)

function Valid-Box($r, $winW, $winH) {
  if ($null -eq $r) { return $false }
  if ([double]::IsInfinity($r.X) -or [double]::IsInfinity($r.Y) -or [double]::IsNaN($r.Width) -or [double]::IsNaN($r.Height)) { return $false }
  if ($r.Width -lt 180 -or $r.Height -lt 22 -or $r.Height -gt 280) { return $false }
  if ($winW -gt 0 -and $winH -gt 0) {
    $areaRatio = ($r.Width * $r.Height) / ($winW * $winH)
    if ($areaRatio -gt 0.42) { return $false }
  }
  return $true
}

$pidCache = @{}

while (($line = [Console]::In.ReadLine()) -ne $null) {
  try {
    $fg = [WinFg]::GetForegroundWindow()
    if ($fg -eq [IntPtr]::Zero) {
      Write-Output '{"ok":false}'
      continue
    }
    [uint32]$fgPid = 0
    [void][WinFg]::GetWindowThreadProcessId($fg, [ref]$fgPid)
    if ($fgPid -eq 0) {
      Write-Output '{"ok":false}'
      continue
    }
    if (-not $pidCache.ContainsKey($fgPid)) {
      if ($pidCache.Count -gt 64) { $pidCache.Clear() }
      $pname = ''
      try { $pname = (Get-Process -Id $fgPid -ErrorAction Stop).ProcessName.ToLowerInvariant() } catch {}
      $pidCache[$fgPid] = $pname
    }
    $app = $pidCache[$fgPid]
    $wrect = New-Object WinFg+RECT
    [void][WinFg]::GetWindowRect($fg, [ref]$wrect)
    $winX = $wrect.L
    $winY = $wrect.T
    $winW = [Math]::Max(0, $wrect.R - $wrect.L)
    $winH = [Math]::Max(0, $wrect.B - $wrect.T)
    if ($winW -lt 240 -or $winH -lt 200) {
      Write-Output '{"ok":false}'
      continue
    }

    $found = $null
    $el = $null
    try { $el = [System.Windows.Automation.AutomationElement]::FocusedElement } catch {}
    if ($null -ne $el) {
      try {
        $ct = $el.Current.ControlType
        if (($ct -eq $editType -or $ct -eq $docType) -and (-not $el.Current.IsOffscreen)) {
          $r = $el.Current.BoundingRectangle
          if (Valid-Box $r $winW $winH) {
            $found = $r
          }
        }
      } catch {}
    }

    # For Claude Desktop, also locate the visible bottom composer input even before click-focus.
    if ($null -eq $found -and $app -eq 'claude') {
      try {
        $winEl = [System.Windows.Automation.AutomationElement]::FromHandle($fg)
        if ($null -ne $winEl) {
          $cands = $winEl.FindAll([System.Windows.Automation.TreeScope]::Descendants, $editOrDoc)
          $bestY = -1
          foreach ($c in $cands) {
            try {
              if ($c.Current.IsOffscreen) { continue }
              $r = $c.Current.BoundingRectangle
              if ((Valid-Box $r $winW $winH) -and $r.Y -ge ($winY + $winH * 0.5)) {
                if ($r.Y -gt $bestY) {
                  $bestY = $r.Y
                  $found = $r
                }
              }
            } catch {}
          }
        }
      } catch {}
    }

    if ($null -ne $found) {
      $x = [int][Math]::Round($found.X)
      $y = [int][Math]::Round($found.Y)
      $w = [int][Math]::Round($found.Width)
      $h = [int][Math]::Round($found.Height)
      $safeApp = ($app -replace '[^a-z0-9._-]', '')
      Write-Output "{`"ok`":true,`"app`":`"$safeApp`",`"x`":$x,`"y`":$y,`"w`":$w,`"h`":$h,`"winId`":`"$($fg.ToInt64())`"}"
    } else {
      Write-Output '{"ok":false}'
    }
  } catch {
    Write-Output '{"ok":false}'
  }
}
