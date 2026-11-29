import { MAIN_SCRIPT_ID } from "../runtime/types";

export class UserScriptsUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Chrome не разрешает пользовательские скрипты. Откройте настройки oboro в Chrome, включите «Разрешить пользовательские скрипты» (Allow User Scripts) и перезагрузите расширение. В Chrome до 138 включите режим разработчика.", { cause });
    this.name = "UserScriptsUnavailableError";
  }
}

export async function readMainScripts(): Promise<chrome.userScripts.RegisteredUserScript[]> {
  try {
    return await chrome.userScripts.getScripts({ ids: [MAIN_SCRIPT_ID] });
  } catch (cause) {
    throw new UserScriptsUnavailableError(cause);
  }
}
