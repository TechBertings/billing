import React from "react";
import { inputCls, selectCls, Field } from "./shared_ui";

function SelectInput({ name, value, onChange, disabled, options, optionKey, placeholder, required = false }) {
  return (
    <select
      name={name}
      value={value}
      onChange={onChange}
      className={`${selectCls} ${!value ? "text-slate-400" : ""}`}
      disabled={disabled}
    >
      {required ? (
        <option value="" disabled hidden>{placeholder}</option>
      ) : (
        <option value="">{placeholder}</option>
      )}
      {options.map((o) => (
        <option key={o.id} value={o[optionKey]} className="text-slate-900">
          {o[optionKey]}
        </option>
      ))}
    </select>
  );
}
export default function Step2BusinessInfo({ formData, handleChange, dropdowns, ddLoading }) {
  const isSoleProp = formData.business_registration === "Sole Proprietor";

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

      <Field
  label={
    <>
      Business Registration <span className="text-red-500">*</span>
    </>
  }
>
        <select
          name="business_registration"
          value={formData.business_registration}
          onChange={handleChange}
          className={selectCls}
          disabled={ddLoading}
        >
          <option value="">— Select —</option>
          {dropdowns.business_registration.map((o) => (
            <option key={o.id} value={o.business_registration}>
              {o.business_registration}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Line of Business">
  <SelectInput
  name="line_of_business"
  value={formData.line_of_business}
  onChange={handleChange}
  disabled={ddLoading}
  options={dropdowns.line_of_business}
  optionKey="line_of_business"
  placeholder="Select line of business"
/>
      </Field>

      {/* Sole Proprietor → First / Middle / Last Name | Others → Business Name */}
      {isSoleProp ? (
        <>
          <Field label="First Name">
            <input
              type="text"
              name="first_name"
              value={formData.first_name}
              onChange={handleChange}
              placeholder="Enter first name"
              className={inputCls}
            />
          </Field>
          <Field label="Middle Name">
            <input
              type="text"
              name="middle_name"
              value={formData.middle_name}
              onChange={handleChange}
              placeholder="Enter middle name"
              className={inputCls}
            />
          </Field>
          <Field label="Last Name">
            <input
              type="text"
              name="last_name"
              value={formData.last_name}
              onChange={handleChange}
              placeholder="Enter last name"
              className={inputCls}
            />
          </Field>
        </>
      ) : (
        <Field label="Business Name">
          <input
            type="text"
            name="business_name"
            value={formData.business_name}
            onChange={handleChange}
            placeholder="Enter business name"
            className={inputCls}
          />
        </Field>
      )}

      <Field label="Trade Name">
        <input
          type="text"
          name="trade_name"
          value={formData.trade_name}
          onChange={handleChange}
          placeholder="Enter trade name"
          className={inputCls}
        />
      </Field>

      <Field label="Tax Type">
        <select
          name="tax_type"
          value={formData.tax_type}
          onChange={handleChange}
          className={selectCls}
          disabled={ddLoading}
        >
          <option value="">— Select —</option>
          {dropdowns.tax_type.map((o) => (
            <option key={o.id} value={o.tax_type}>
              {o.tax_type}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Source of Income">
        <select
          name="source_of_income"
          value={formData.source_of_income}
          onChange={handleChange}
          className={selectCls}
          disabled={ddLoading}
        >
          <option value="">— Select —</option>
          {dropdowns.source_of_income.map((o) => (
            <option key={o.id} value={o.source_of_income}>
              {o.source_of_income}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Tax Payer Classification (RA 11976)">
        <select
          name="tax_payer_classification"
          value={formData.tax_payer_classification}
          onChange={handleChange}
          className={selectCls}
          disabled={ddLoading}
        >
          <option value="">— Select —</option>
          {dropdowns.tax_payer_classification.map((o) => (
            <option key={o.id} value={o.tax_payer_classification}>
              {o.tax_payer_classification}
            </option>
          ))}
        </select>
      </Field>

    </div>
  );
}