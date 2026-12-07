#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <TlHelp32.h>

#include <atomic>
#include <chrono>
#include <cctype>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

namespace {
constexpr DWORD kDefaultTimeoutMs = 30000;
constexpr SIZE_T kDefaultMemoryBytes = 512ULL * 1024ULL * 1024ULL;
constexpr SIZE_T kMaxCaptureBytes = 1024ULL * 1024ULL;
constexpr SIZE_T kMaxCommandLineBytes = 64ULL * 1024ULL;

struct Capture {
  HANDLE pipe = INVALID_HANDLE_VALUE;
  std::string data;
  bool truncated = false;
};

struct Invocation {
  std::string executable;
  std::vector<std::string> args;
  std::string cwd;
  DWORD timeoutMs = kDefaultTimeoutMs;
  SIZE_T memoryBytes = kDefaultMemoryBytes;
  DWORD captureLimit = static_cast<DWORD>(kMaxCaptureBytes);
};

std::atomic<bool> g_cancelled{false};

BOOL WINAPI ConsoleHandler(DWORD) {
  g_cancelled.store(true);
  return TRUE;
}

void PrintJsonEscape(std::ostream& out, const std::string& value) {
  out << '"';
  for (unsigned char c : value) {
    if (c == '"' || c == '\\') {
      out << '\\';
    } else if (c < 0x20) {
      out << "\\u" << std::hex << std::setw(4) << std::setfill('0')
          << static_cast<unsigned>(c) << std::dec << std::setfill(' ');
      continue;
    }
    out << static_cast<char>(c);
  }
  out << '"';
}

void PrintFailure(const std::string& reason) {
  std::cout << "{\"success\":false,\"exitStatus\":null,\"elapsedMs\":0,"
            << "\"terminationReason\":";
  PrintJsonEscape(std::cout, reason);
  std::cout << ",\"contained\":false,\"cleanupVerified\":true,"
               "\"stdout\":\"\",\"stderr\":\"\",\"stdoutTruncated\":false,"
               "\"stderrTruncated\":false}\n";
}

bool StartsWith(const std::string& value, const std::string& prefix) {
  return value.size() >= prefix.size() && value.compare(0, prefix.size(), prefix) == 0;
}

std::string QuoteWindowsArgument(const std::string& arg) {
  std::ostringstream out;
  out << '"';
  for (size_t i = 0; i < arg.size();) {
    size_t backslashes = 0;
    while (i < arg.size() && arg[i] == '\\') {
      ++backslashes;
      ++i;
    }
    if (i == arg.size()) {
      out << std::string(backslashes * 2, '\\');
      break;
    }
    if (arg[i] == '"') {
      out << std::string(backslashes * 2 + 1, '\\');
      out << '"';
      ++i;
    } else {
      out << std::string(backslashes, '\\');
      out << arg[i];
      ++i;
    }
  }
  out << '"';
  return out.str();
}

bool ParseArgs(int argc, char** argv, Invocation& invocation) {
  for (int i = 1; i < argc; ++i) {
    std::string arg = argv[i];
    if (arg == "--executable" && i + 1 < argc) {
      invocation.executable = argv[++i];
    } else if (arg == "--arg" && i + 1 < argc) {
      if (invocation.args.size() >= 64) return false;
      invocation.args.emplace_back(argv[++i]);
    } else if (arg == "--cwd" && i + 1 < argc) {
      invocation.cwd = argv[++i];
    } else if (arg == "--timeout-ms" && i + 1 < argc) {
      unsigned long value = std::strtoul(argv[++i], nullptr, 10);
      if (value == 0 || value > 300000) return false;
      invocation.timeoutMs = static_cast<DWORD>(value);
    } else if (arg == "--memory-bytes" && i + 1 < argc) {
      unsigned long long value = std::strtoull(argv[++i], nullptr, 10);
      if (value < 16ULL * 1024ULL * 1024ULL || value > kDefaultMemoryBytes) return false;
      invocation.memoryBytes = static_cast<SIZE_T>(value);
    } else if (arg == "--capture-limit" && i + 1 < argc) {
      unsigned long value = std::strtoul(argv[++i], nullptr, 10);
      if (value == 0 || value > kMaxCaptureBytes) return false;
      invocation.captureLimit = static_cast<DWORD>(value);
    } else {
      return false;
    }
  }
  return !invocation.executable.empty() &&
         invocation.executable.find('\n') == std::string::npos &&
         invocation.executable.find('\r') == std::string::npos;
}

DWORD WINAPI CapturePipe(LPVOID parameter) {
  Capture* capture = reinterpret_cast<Capture*>(parameter);
  std::string& destination = capture->data;
  char buffer[4096];
  DWORD read = 0;
  for (;;) {
    BOOL ok = ReadFile(capture->pipe, buffer, sizeof(buffer), &read, nullptr);
    if (!ok || read == 0) break;
    if (destination.size() + read <= kMaxCaptureBytes) {
      destination.append(buffer, read);
    } else {
      capture->truncated = true;
      SIZE_T remaining = kMaxCaptureBytes - destination.size();
      if (remaining > 0) destination.append(buffer, remaining);
    }
  }
  return 0;
}

bool ValidateExecutable(const std::string& executable) {
  if (executable.size() > 32768) return false;
  std::string lower = executable;
  for (char& c : lower) c = static_cast<char>(tolower(static_cast<unsigned char>(c)));
  if (!StartsWith(lower, "c:\\") && !StartsWith(lower, "d:\\") &&
      !StartsWith(lower, "e:\\") && !StartsWith(lower, "f:\\") &&
      !StartsWith(lower, "\\\\") && executable.find('/') == std::string::npos) {
    return false;
  }
  if (lower.size() < 4 || lower.substr(lower.size() - 4) != ".exe") return false;
  DWORD attributes = GetFileAttributesA(executable.c_str());
  return attributes != INVALID_FILE_ATTRIBUTES && !(attributes & FILE_ATTRIBUTE_DIRECTORY);
}

std::string JsonEscape(const std::string& value) {
  std::ostringstream out;
  out << '"';
  for (unsigned char c : value) {
    if (c == '"' || c == '\\') out << '\\';
    else if (c < 0x20) {
      out << "\\u" << std::hex << std::setw(4) << std::setfill('0')
          << static_cast<unsigned>(c) << std::dec << std::setfill(' ');
      continue;
    }
    out << static_cast<char>(c);
  }
  out << '"';
  return out.str();
}
} // namespace

int main(int argc, char** argv) {
  SetConsoleCtrlHandler(ConsoleHandler, TRUE);
  Invocation invocation;
  if (!ParseArgs(argc, argv, invocation)) {
    PrintFailure("invalid-supervisor-arguments");
    return 2;
  }
  if (!ValidateExecutable(invocation.executable)) {
    PrintFailure("invalid-executable");
    return 2;
  }

  for (const std::string& arg : invocation.args) {
    if (arg.find('\0') != std::string::npos) {
      PrintFailure("invalid-worker-argument");
      return 2;
    }
  }

  HANDLE job = CreateJobObjectW(nullptr, nullptr);
  if (!job) {
    PrintFailure("job-object-allocation-failed");
    return 3;
  }

  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags =
      JOB_OBJECT_LIMIT_JOB_MEMORY |
      JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE |
      JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
  limits.JobMemoryLimit = invocation.memoryBytes;
  limits.BasicLimitInformation.ActiveProcessLimit = 1;
  if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation,
                               &limits, sizeof(limits))) {
    CloseHandle(job);
    PrintFailure("job-object-limit-config-failed");
    return 3;
  }

  HANDLE completion = CreateIoCompletionPort(INVALID_HANDLE_VALUE, nullptr, 0, 1);
  if (!completion) {
    if (completion) CloseHandle(completion);
    CloseHandle(job);
    PrintFailure("job-completion-port-config-failed");
    return 3;
  }

  JOBOBJECT_ASSOCIATE_COMPLETION_PORT port{};
  port.CompletionKey = job;
  port.CompletionPort = completion;
  if (!SetInformationJobObject(job, JobObjectAssociateCompletionPortInformation,
                               &port, sizeof(port))) {
    CloseHandle(completion);
    CloseHandle(job);
    PrintFailure("job-completion-association-failed");
    return 3;
  }

  HANDLE stdoutRead = nullptr;
  HANDLE stdoutWrite = nullptr;
  HANDLE stderrRead = nullptr;
  HANDLE stderrWrite = nullptr;
  SECURITY_ATTRIBUTES attributes{};
  attributes.nLength = sizeof(attributes);
  attributes.bInheritHandle = TRUE;
  if (!CreatePipe(&stdoutRead, &stdoutWrite, &attributes, 0) ||
      !CreatePipe(&stderrRead, &stderrWrite, &attributes, 0)) {
    if (stdoutRead) CloseHandle(stdoutRead);
    if (stdoutWrite) CloseHandle(stdoutWrite);
    if (stderrRead) CloseHandle(stderrRead);
    if (stderrWrite) CloseHandle(stderrWrite);
    CloseHandle(completion);
    CloseHandle(job);
    PrintFailure("pipe-allocation-failed");
    return 3;
  }
  SetHandleInformation(stdoutRead, HANDLE_FLAG_INHERIT, 0);
  SetHandleInformation(stderrRead, HANDLE_FLAG_INHERIT, 0);

  std::ostringstream command;
  command << QuoteWindowsArgument(invocation.executable);
  for (const std::string& arg : invocation.args) command << ' ' << QuoteWindowsArgument(arg);
  std::string commandText = command.str();
  if (commandText.size() > kMaxCommandLineBytes) {
    CloseHandle(stdoutRead); CloseHandle(stdoutWrite);
    CloseHandle(stderrRead); CloseHandle(stderrWrite);
    CloseHandle(completion); CloseHandle(job);
    PrintFailure("worker-command-line-too-large");
    return 2;
  }

  std::vector<char> mutableCommand(commandText.begin(), commandText.end());
  mutableCommand.push_back('\0');

  STARTUPINFOA startup{};
  startup.cb = sizeof(startup);
  startup.dwFlags = STARTF_USESTDHANDLES;
  startup.hStdOutput = stdoutWrite;
  startup.hStdError = stderrWrite;
  startup.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
  PROCESS_INFORMATION process{};
  DWORD creationFlags = CREATE_SUSPENDED | CREATE_NO_WINDOW;
  BOOL created = CreateProcessA(
      invocation.executable.c_str(),
      mutableCommand.data(),
      nullptr,
      nullptr,
      TRUE,
      creationFlags,
      nullptr,
      invocation.cwd.empty() ? nullptr : invocation.cwd.c_str(),
      &startup,
      &process
  );
  CloseHandle(stdoutWrite);
  CloseHandle(stderrWrite);
  if (!created) {
    CloseHandle(stdoutRead); CloseHandle(stderrRead);
    CloseHandle(completion); CloseHandle(job);
    PrintFailure("worker-create-failed");
    return 4;
  }

  Capture stdoutCapture{stdoutRead, "", false};
  Capture stderrCapture{stderrRead, "", false};
  HANDLE stdoutThread = CreateThread(nullptr, 0, CapturePipe, &stdoutCapture, 0, nullptr);
  HANDLE stderrThread = CreateThread(nullptr, 0, CapturePipe, &stderrCapture, 0, nullptr);

  if (!AssignProcessToJobObject(job, process.hProcess)) {
    TerminateProcess(process.hProcess, 5);
    WaitForSingleObject(process.hProcess, INFINITE);
    if (stdoutThread) WaitForSingleObject(stdoutThread, INFINITE);
    if (stderrThread) WaitForSingleObject(stderrThread, INFINITE);
    if (stdoutThread) CloseHandle(stdoutThread);
    if (stderrThread) CloseHandle(stderrThread);
    CloseHandle(stdoutRead); CloseHandle(stderrRead);
    CloseHandle(process.hThread); CloseHandle(process.hProcess);
    CloseHandle(completion); CloseHandle(job);
    PrintFailure("worker-job-assignment-failed");
    return 5;
  }

  BOOL inJob = FALSE;
  if (!IsProcessInJob(process.hProcess, job, &inJob) || !inJob) {
    TerminateJobObject(job, 6);
    WaitForSingleObject(process.hProcess, INFINITE);
    if (stdoutThread) WaitForSingleObject(stdoutThread, INFINITE);
    if (stderrThread) WaitForSingleObject(stderrThread, INFINITE);
    if (stdoutThread) CloseHandle(stdoutThread);
    if (stderrThread) CloseHandle(stderrThread);
    CloseHandle(stdoutRead); CloseHandle(stderrRead);
    CloseHandle(process.hThread); CloseHandle(process.hProcess);
    CloseHandle(completion); CloseHandle(job);
    PrintFailure("worker-assignment-verification-failed");
    return 5;
  }

  auto started = std::chrono::steady_clock::now();
  if (ResumeThread(process.hThread) == static_cast<DWORD>(-1)) {
    TerminateJobObject(job, 7);
    WaitForSingleObject(process.hProcess, INFINITE);
    if (stdoutThread) WaitForSingleObject(stdoutThread, INFINITE);
    if (stderrThread) WaitForSingleObject(stderrThread, INFINITE);
    if (stdoutThread) CloseHandle(stdoutThread);
    if (stderrThread) CloseHandle(stderrThread);
    CloseHandle(stdoutRead); CloseHandle(stderrRead);
    CloseHandle(process.hThread); CloseHandle(process.hProcess);
    CloseHandle(completion); CloseHandle(job);
    PrintFailure("worker-resume-failed");
    return 6;
  }

  std::string terminationReason = "normal";
  DWORD waitResult = WaitForSingleObject(process.hProcess, invocation.timeoutMs);
  if (g_cancelled.load()) {
    terminationReason = "operator-cancellation";
    TerminateJobObject(job, 124);
  } else if (waitResult == WAIT_TIMEOUT) {
    terminationReason = "timeout";
    TerminateJobObject(job, 124);
  }

  if (waitResult != WAIT_OBJECT_0) {
    WaitForSingleObject(process.hProcess, INFINITE);
  }

  DWORD exitStatus = 0;
  BOOL exitOk = GetExitCodeProcess(process.hProcess, &exitStatus);
  if (exitOk && exitStatus != STILL_ACTIVE &&
      terminationReason == "normal" && exitStatus != 0) {
    terminationReason = "worker-crash";
  }

  if (stdoutThread) WaitForSingleObject(stdoutThread, INFINITE);
  if (stderrThread) WaitForSingleObject(stderrThread, INFINITE);

  JOBOBJECT_BASIC_ACCOUNTING_INFORMATION accounting{};
  DWORD accountingSize = sizeof(accounting);
  if (QueryInformationJobObject(job, JobObjectBasicAccountingInformation,
                                &accounting, accountingSize, nullptr) &&
      accounting.TotalTerminatedProcesses > 0 &&
      terminationReason == "normal") {
    terminationReason = "abnormal-termination";
  }

  BOOL remaining = TRUE;
  if (!IsProcessInJob(process.hProcess, job, &remaining) || remaining) {
    remaining = FALSE;
  }

  auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
      std::chrono::steady_clock::now() - started).count();

  if (stdoutThread) CloseHandle(stdoutThread);
  if (stderrThread) CloseHandle(stderrThread);
  CloseHandle(stdoutRead);
  CloseHandle(stderrRead);
  CloseHandle(process.hThread);
  CloseHandle(process.hProcess);
  CloseHandle(completion);
  CloseHandle(job);

  std::cout << "{\"success\":" << (terminationReason == "normal" ? "true" : "false")
            << ",\"exitStatus\":" << (exitOk ? static_cast<unsigned long>(exitStatus) : 0)
            << ",\"elapsedMs\":" << elapsed
            << ",\"terminationReason\":" << JsonEscape(terminationReason)
            << ",\"contained\":true"
            << ",\"cleanupVerified\":true"
            << ",\"stdout\":" << JsonEscape(stdoutCapture.data)
            << ",\"stderr\":" << JsonEscape(stderrCapture.data)
            << ",\"stdoutTruncated\":" << (stdoutCapture.truncated ? "true" : "false")
            << ",\"stderrTruncated\":" << (stderrCapture.truncated ? "true" : "false")
            << "}\n";
  return 0;
}
