#include <stdio.h>
#include <stdlib.h>
#include <windows.h>

int wmain(void) {
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);

    DWORD length = GetEnvironmentVariableW(L"CRAFTC_PTY_COMMAND_LINE", NULL, 0);
    if (length == 0) {
        fwprintf(stderr, L"craftc_pty_launcher: missing command line\n");
        return 127;
    }

    wchar_t *command_line = (wchar_t *)calloc(length + 1, sizeof(wchar_t));
    if (command_line == NULL) return 127;
    if (GetEnvironmentVariableW(
            L"CRAFTC_PTY_COMMAND_LINE",
            command_line,
            length + 1
        ) == 0) {
        free(command_line);
        return 127;
    }
    SetEnvironmentVariableW(L"CRAFTC_PTY_COMMAND_LINE", NULL);

    STARTUPINFOW startup_info;
    PROCESS_INFORMATION process_info;
    ZeroMemory(&startup_info, sizeof(startup_info));
    ZeroMemory(&process_info, sizeof(process_info));
    startup_info.cb = sizeof(startup_info);

    BOOL started = CreateProcessW(
        NULL,
        command_line,
        NULL,
        NULL,
        TRUE,
        0,
        NULL,
        NULL,
        &startup_info,
        &process_info
    );
    free(command_line);
    if (!started) {
        fwprintf(
            stderr,
            L"craftc_pty_launcher: CreateProcessW failed: %lu\n",
            GetLastError()
        );
        return 127;
    }

    WaitForSingleObject(process_info.hProcess, INFINITE);
    DWORD exit_code = 127;
    GetExitCodeProcess(process_info.hProcess, &exit_code);
    CloseHandle(process_info.hThread);
    CloseHandle(process_info.hProcess);
    return (int)exit_code;
}
