import { isNotDefined } from '@togglecorp/fujs';

import {
    type AppEnumCollectionDataStatusTypeEnum,
    type AppEnumCollectionExtractionDataSource,
    type AppEnumCollectionExtractionDataSourceValidationStatus,
    type AppEnumCollectionPyStacLoadDataItemType,
    type AppEnumCollectionPyStacLoadDataStatus,
} from '#generated/types/graphql';

type EnumType = NonNullable<AppEnumCollectionExtractionDataSource
    | AppEnumCollectionExtractionDataSourceValidationStatus
    | AppEnumCollectionDataStatusTypeEnum
    | AppEnumCollectionPyStacLoadDataItemType
    | AppEnumCollectionPyStacLoadDataStatus>;

export default function getEnumLabelFromValue(
    enumKey: EnumType['key'] | null | undefined,
    enumList: EnumType[],
) {
    if (isNotDefined(enumKey) || isNotDefined(enumList)) {
        return undefined;
    }
    const foundItem = enumList.find((item) => item.key === enumKey);
    if (!foundItem) {
        return undefined;
    }
    return foundItem?.label;
}

export type TabType = 'extraction' | 'transformation' | 'load';
