import {
    BasePhdAdapter,
    JobsAcUkPhdAdapter,
    AcademicTransferPhdAdapter,
    EuraxessPhdAdapter,
} from './academic-portals';
import {
    LinkedInPhdAdapter,
    ArbeitnowPhdAdapter,
    RemotivePhdAdapter,
} from './existing-boards-phd';

export type { BasePhdAdapter };

export function getAllPhdAdapters(): BasePhdAdapter[] {
    return [
        new LinkedInPhdAdapter(),
        new JobsAcUkPhdAdapter(),
        new AcademicTransferPhdAdapter(),
        new ArbeitnowPhdAdapter(),
        new RemotivePhdAdapter(),
        new EuraxessPhdAdapter(),
    ];
}
