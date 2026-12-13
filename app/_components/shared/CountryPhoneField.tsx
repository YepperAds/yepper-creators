'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js';

interface CountryOption {
  code: CountryCode;
  name: string;
  callingCode: string;
  flag: string;
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

const COUNTRIES: CountryOption[] = getCountries()
  .map((code) => ({
    code,
    name: regionNames.of(code) || code,
    callingCode: getCountryCallingCode(code),
    flag: String.fromCodePoint(...[...code].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65)),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

interface CountryPhoneFieldProps {
  country: CountryCode;
  phoneNumber: string;
  onCountryChange: (country: CountryCode) => void;
  onPhoneNumberChange: (phoneNumber: string) => void;
}

export default function CountryPhoneField({
  country,
  phoneNumber,
  onCountryChange,
  onPhoneNumberChange,
}: CountryPhoneFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const selectedCountry = COUNTRIES.find((option) => option.code === country) || COUNTRIES[0];
  const filteredCountries = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return COUNTRIES;
    const dialDigits = term.replace(/\D/g, '');
    return COUNTRIES.filter((option) => (
      option.name.toLowerCase().includes(term)
      || option.code.toLowerCase().includes(term)
      || `+${option.callingCode}`.includes(term)
      || (dialDigits.length > 0 && option.callingCode.includes(dialDigits))
    ));
  }, [search]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={pickerRef} className="relative mt-1.5 flex">
      <button
        type="button"
        aria-label={`Country: ${selectedCountry.name}, calling code +${selectedCountry.callingCode}`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => {
          setSearch('');
          setIsOpen((open) => !open);
        }}
        className="min-h-11 shrink-0 rounded-l-md bg-surface-3 px-3 text-sm text-main ring-1 ring-inset ring-hairline hover:bg-surface-2 focus:z-10 focus:outline-none focus:ring-2 focus:ring-main/70"
      >
        <span aria-hidden="true">{selectedCountry.flag}</span>
        <span className="ml-1.5">+{selectedCountry.callingCode}</span>
        <span className="sr-only"> Select country</span>
      </button>
      <input
        type="tel"
        value={phoneNumber}
        onChange={(event) => onPhoneNumberChange(event.target.value)}
        autoComplete="tel-national"
        required
        maxLength={30}
        placeholder="Phone number"
        aria-labelledby="quote-phone-label"
        className="min-h-11 min-w-0 flex-1 rounded-r-md bg-surface-3 px-3 py-2.5 text-[15px] font-normal text-main outline-none ring-1 ring-inset ring-hairline transition-shadow placeholder:text-subtle focus:z-10 focus:ring-2 focus:ring-main/70"
      />
      {isOpen && (
        <div className="absolute left-0 top-full z-30 mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface-1 shadow-xl">
          <label className="sr-only" htmlFor="phone-country-search">Search countries</label>
          <input
            id="phone-country-search"
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search country or code"
            className="min-h-11 w-full border-b border-border bg-surface-2 px-3 text-sm text-main outline-none placeholder:text-subtle focus:ring-2 focus:ring-inset focus:ring-main/70"
          />
          <div role="listbox" aria-label="Countries" className="max-h-60 overflow-y-auto p-1">
            {filteredCountries.map((option) => (
              <button
                key={option.code}
                type="button"
                role="option"
                aria-selected={option.code === country}
                onClick={() => {
                  onCountryChange(option.code);
                  setIsOpen(false);
                }}
                className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-main hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
              >
                <span aria-hidden="true" className="w-6">{option.flag}</span>
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                <span className="text-subtle">+{option.callingCode}</span>
              </button>
            ))}
            {filteredCountries.length === 0 && (
              <p className="px-3 py-4 text-sm text-subtle">No countries found.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
