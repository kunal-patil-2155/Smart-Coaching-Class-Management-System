import BaseService from './baseService.js';

class BatchService extends BaseService {
    constructor() {
        super('batches');
    }
}

export const batchService = new BatchService();
