/**
 * Subset of Proxycurl person profile response for typing.
 * @see https://nubela.co/proxycurl/docs
 */
export type ProxycurlExperience = {
  title?: string;
  company?: string;
  starts_at?: { year?: number; month?: number };
  ends_at?: { year?: number; month?: number } | null;
  description?: string;
};

export type ProxycurlEducation = {
  school?: string;
  degree_name?: string;
  field_of_study?: string;
};

export type ProxycurlPersonProfile = {
  public_identifier?: string;
  full_name?: string;
  headline?: string;
  summary?: string;
  occupation?: string;
  experiences?: ProxycurlExperience[];
  education?: ProxycurlEducation[];
  /** Activity / posts when requested */
  activities?: unknown[];
  error?: string;
  message?: string;
};
