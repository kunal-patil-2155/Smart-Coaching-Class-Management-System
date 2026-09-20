import BaseService from './baseService.js';

class AcademicEntityService extends BaseService {
    constructor(collectionName) {
        super(collectionName);
    }
}

export const courseService = new AcademicEntityService('courses');
export const yearService = new AcademicEntityService('years');
export const semesterService = new AcademicEntityService('semesters');
export const subjectService = new AcademicEntityService('subjects');
