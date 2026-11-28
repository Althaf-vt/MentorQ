import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { Field, fieldDescription, type FieldContent } from '../Field';
import { AnimatedTextField } from '../AnimatedTextField/AnimatedTextField';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & FieldContent & {
  sensitive?: boolean;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, id, className, sensitive, 'aria-describedby': describedBy, ...props }, ref) => {
    const generatedId = useId();
    const controlId = id ?? generatedId;
    return (
      <Field id={controlId} label={label} hint={hint} error={error}>
        <AnimatedTextField sensitive={sensitive}>
          <input {...props} ref={ref} id={controlId}
            className={['mqds-control', className].filter(Boolean).join(' ')}
            aria-invalid={error ? true : props['aria-invalid']}
            aria-describedby={fieldDescription(controlId, hint, error, describedBy)} />
        </AnimatedTextField>
      </Field>
    );
  }
);
Input.displayName = 'Input';
