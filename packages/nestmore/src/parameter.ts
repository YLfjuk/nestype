type ParameterMismatch<T> = {
	readonly "The parameter's type does not accept the injected value": T;
};

/** Accepts anything when a parameter of type `P` accepts `T`, and otherwise nothing. */
export type CheckParameter<T, P> = [T] extends [P] ? unknown : ParameterMismatch<T>;
