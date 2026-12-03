' Roda o alterdata-noturno.cmd sem abrir janela na sessao do servidor e devolve o resultado para a tarefa agendada.
Set shell = CreateObject("WScript.Shell")
pasta = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
WScript.Quit shell.Run("cmd /c """ & pasta & "\alterdata-noturno.cmd""", 0, True)
