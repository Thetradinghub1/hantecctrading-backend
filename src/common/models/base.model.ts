export interface Row {
    _id: string;
    [key: string]: any;
}
export interface BaseModel extends Row {
    createdAt: Date;
    updatedAt?: Date;
}
