' Starts the Telegram bot in the background with no window or taskbar button.
Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "cmd /c """ & here & "\run-telegram-forever.cmd""", 0, False
