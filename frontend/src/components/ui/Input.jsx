import { cn } from '../../lib/utils';
import { forwardRef, useId } from 'react';

export const Input = forwardRef(({ className = '', error, label, id, ...props }, ref) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <div className="w-full">
      {label && <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-text">{label}</label>}
      <input
        ref={ref}
        id={inputId}
        className={cn(
          'w-full px-3 py-2 rounded-md border bg-white text-text placeholder-text-light',
          'focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent',
          'disabled:bg-gray-50 disabled:cursor-not-allowed',
          'transition-colors duration-150',
          error ? 'border-danger focus:ring-danger' : 'border-border hover:border-gray-300',
          className
        )}
        {...props}
      />
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
});

Input.displayName = 'Input';

export const Textarea = forwardRef(({ className = '', error, label, id, rows = 3, ...props }, ref) => {
  const generatedId = useId();
  const textareaId = id || generatedId;
  return (
    <div className="w-full">
      {label && <label htmlFor={textareaId} className="mb-1 block text-sm font-medium text-text">{label}</label>}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        className={cn(
          'w-full px-3 py-2 rounded-md border bg-white text-text placeholder-text-light resize-y',
          'focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent',
          'disabled:bg-gray-50 disabled:cursor-not-allowed',
          'transition-colors duration-150',
          error ? 'border-danger focus:ring-danger' : 'border-border hover:border-gray-300',
          className
        )}
        {...props}
      />
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
});

Textarea.displayName = 'Textarea';

export const Select = forwardRef(({ className = '', error, options = [], ...props }, ref) => {
  return (
    <div className="w-full">
      <select
        ref={ref}
        className={cn(
          'w-full px-3 py-2 rounded-md border bg-white text-text appearance-none',
          'focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent',
          'disabled:bg-gray-50 disabled:cursor-not-allowed',
          'transition-colors duration-150',
          error ? 'border-danger focus:ring-danger' : 'border-border hover:border-gray-300',
          className
        )}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
});

Select.displayName = 'Select';
