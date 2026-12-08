type LogLevel = 'info' | 'warn' | 'error';

/** 统一输出格式并限制只使用 info/warn/error 三种级别 */
function emit(level: LogLevel, module: string, message: string, detail?: unknown): void {
  const stamp = new Date().toISOString().slice(11, 23);
  const prefix = `[${stamp}] [${level.toUpperCase()}] [${module}] ${message}`;
  if (detail !== undefined) {
    console[level](prefix, detail);
    return;
  }
  console[level](prefix);
}

/** 轻量日志工具，避免引入额外运行时依赖并禁用 debug 级别 */
export const logger = {
  info(module: string, message: string, detail?: unknown): void {
    emit('info', module, message, detail);
  },
  warn(module: string, message: string, detail?: unknown): void {
    emit('warn', module, message, detail);
  },
  error(module: string, message: string, detail?: unknown): void {
    emit('error', module, message, detail);
  }
};
