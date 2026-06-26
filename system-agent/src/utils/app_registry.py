import os
from typing import Dict, List, Optional

# ── Windows Applications ────────────────────────────────────────────────────────
# UWP / Microsoft Store apps require "explorer.exe shell:AppsFolder\<PackageFamilyName>!<AppId>"
KNOWN_APPS_WIN: Dict[str, List[str]] = {
    # Media & Entertainment
    "spotify":        ["explorer.exe", "shell:AppsFolder\\SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"],
    "netflix":        ["explorer.exe", "shell:AppsFolder\\4DF9E0F8.Netflix_mcm4njqhnhss8!Netflix"],
    "whatsapp":       ["explorer.exe", "shell:AppsFolder\\5319275A.WhatsAppDesktop_cv1g1gvanyjgm!WhatsAppDesktop"],
    "prime video":    ["explorer.exe", "shell:AppsFolder\\AmazonVideo.PrimeVideo_pwbj9vvecjh7j!AmazonVideo"],
    
    # Microsoft built-ins
    "calculator":     ["explorer.exe", "shell:AppsFolder\\Microsoft.WindowsCalculator_8wekyb3d8bbwe!App"],
    "calendar":       ["explorer.exe", "shell:AppsFolder\\microsoft.windowscommunicationsapps_8wekyb3d8bbwe!microsoft.windowslive.calendar"],
    "mail":           ["explorer.exe", "shell:AppsFolder\\microsoft.windowscommunicationsapps_8wekyb3d8bbwe!microsoft.windowslive.mail"],
    "teams":          ["explorer.exe", "shell:AppsFolder\\MSTeams_8wekyb3d8bbwe!MSTeams"],
    "store":          ["explorer.exe", "shell:AppsFolder\\Microsoft.WindowsStore_8wekyb3d8bbwe!App"],
    "settings":       ["explorer.exe", "ms-settings:"],
    "task manager":   ["taskmgr.exe"],
    "file explorer":  ["explorer.exe"],
    "explorer":       ["explorer.exe"],
    
    # Common executables
    "chrome":         ["chrome.exe"],
    "google chrome":  ["chrome.exe"],
    "firefox":        ["firefox.exe"],
    "edge":           ["msedge.exe"],
    "vs code":        ["code.exe"],
    "visual studio code": ["code.exe"],
    "notepad":        ["notepad.exe"],
    "paint":          ["mspaint.exe"],
    "word":           ["WINWORD.EXE"],
    "excel":          ["EXCEL.EXE"],
    "powerpoint":     ["POWERPNT.EXE"],
    "vlc":            ["vlc.exe"],
    "discord":        ["discord.exe"],
    "telegram":       ["telegram.exe"],
}

# ── Linux Applications (Debian/Ubuntu/GNOME Defaults) ───────────────────────────
# File explorer on GNOME is nautilus, text editor is gedit/gnome-text-editor.
KNOWN_APPS_LINUX: Dict[str, List[str]] = {
    "spotify":        ["spotify"],
    "chrome":         ["google-chrome"],
    "google chrome":  ["google-chrome"],
    "firefox":        ["firefox"],
    "vs code":        ["code"],
    "visual studio code": ["code"],
    
    "notepad":        ["gedit"],
    "text editor":    ["gedit"],
    "calculator":     ["gnome-calculator"],
    
    # Running 'nautilus' or 'dolphin' or 'xdg-open ~' opens the file manager
    "file explorer":  ["nautilus", os.path.expanduser("~")],
    "explorer":       ["nautilus", os.path.expanduser("~")],
    "files":          ["nautilus", os.path.expanduser("~")],
    
    "discord":        ["discord"],
    "telegram":       ["telegram-desktop"],
}

def get_app_command(app_name: str, platform: str) -> Optional[List[str]]:
    """Retrieve the platform-specific launch command for a known application."""
    key = app_name.strip().lower()
    if platform == "win32":
        return KNOWN_APPS_WIN.get(key)
    else:
        return KNOWN_APPS_LINUX.get(key)
