// Adapter exports and registration

export { BaseJobAdapter, AdapterRegistry, adapterRegistry } from './base';

// LinkedIn adapter (Europe-wide job search)
export { LinkedInAdapter } from './linkedin-glassdoor';

// Career Pages adapter (Company career pages - Greenhouse, Lever)
export { CareerPagesAdapter } from './career-pages';

// Remotive adapter (Remote tech jobs)
export { RemotiveAdapter } from './remotive';

// Arbeitnow adapter (European jobs with native visa sponsorship flag)
export { ArbeitnowAdapter } from './arbeitnow';

// Adzuna adapter (Large European job aggregator - requires API key)
export { AdzunaAdapter } from './adzuna';

// Register adapters
import { adapterRegistry } from './base';
import { LinkedInAdapter } from './linkedin-glassdoor';
import { CareerPagesAdapter } from './career-pages';
import { RemotiveAdapter } from './remotive';
import { ArbeitnowAdapter } from './arbeitnow';
import { AdzunaAdapter } from './adzuna';

// Auto-register adapters on import
adapterRegistry.register(new LinkedInAdapter());
adapterRegistry.register(new CareerPagesAdapter());
adapterRegistry.register(new RemotiveAdapter());
adapterRegistry.register(new ArbeitnowAdapter());
adapterRegistry.register(new AdzunaAdapter());
